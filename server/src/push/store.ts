// What push keeps (server/migrations): the Expo tokens, a person's notification settings, the log of
// what was pushed (person, kind, day and time: never words), Expo's tickets until their receipts are
// read, and the once-a-day claims. Every row read is checked with zod; every statement is
// parameterised.
//
// A push is claimed for a person in one transaction under a lock on the person, so the day's cap
// and a kind's gap (one `message` in 15 minutes, one `cheer` in 60) hold when two pushes race.

import { randomUUID } from 'node:crypto';

import { z } from 'zod';

import { GATE_CONSENT_VERSIONS } from '../consent/store.js';
import type { Db } from '../people/db.js';
import { isPersonId, type PersonId } from '../people/ids.js';
import type { PushKind } from './words.js';

/** At most this many tokens a person; a newer one replaces the one registered longest ago. */
export const TOKENS_A_PERSON = 5;

export type Platform = 'ios' | 'android';

/** Quiet hours as minutes of the group's day, or null for none. */
export type Quiet = Readonly<{ from: number; to: number }> | null;

export type PersonSettings = Readonly<{ friendsCheckIns: boolean; friendsTrainingNow: boolean; quiet: Quiet }>;

/** A change to them: `friendsTrainingNow` left out stays as it is (an older app does not send it). */
export type SettingsChange = Omit<PersonSettings, 'friendsTrainingNow'> & Readonly<{ friendsTrainingNow?: boolean }>;

/** A current member as push sees them. */
export type Listener = Readonly<{
  personId: PersonId;
  memberId: string;
  muted: boolean;
  settings: PersonSettings;
  /** Agreed to a wording the gate takes (GATE_CONSENT_VERSIONS), on the server and in Automatos. */
  agreed: boolean;
  erasing: boolean;
  /** Blocked the person a push is about. */
  blocksAbout: boolean;
  /** Blocked by the person a push is about. */
  blockedByAbout: boolean;
}>;

/** `gapMs`: at most one push of this kind a person in this long; null for no gap. */
export type Claim = Readonly<{ personId: PersonId; kind: PushKind; day: string; at: Date; cap: number; gapMs: number | null }>;

/** The once-a-day claims of a group. */
export type DayKind = 'trained_today' | 'plan';

export type KeptTicket = Readonly<{ ticketId: string; personId: PersonId; token: string }>;

export interface PushStore {
  putToken(personId: PersonId, token: string, platform: Platform, at: Date): Promise<void>;
  deleteToken(personId: PersonId, token: string): Promise<void>;
  dropToken(token: string): Promise<void>;
  tokensOf(personIds: readonly PersonId[]): Promise<ReadonlyMap<PersonId, readonly string[]>>;
  settingsOf(personId: PersonId): Promise<PersonSettings>;
  /** Sets them, and answers them as they are then. */
  setSettings(personId: PersonId, change: SettingsChange): Promise<PersonSettings>;
  /** The group's current members, with what push needs; `about` is the person a push is about. */
  listenersIn(groupId: string, about: PersonId | null): Promise<Listener[]>;
  /** Counts a push for the person, unless it is over the day's cap or inside its kind's gap. */
  claim(claim: Claim): Promise<boolean>;
  keepTickets(tickets: readonly KeptTicket[], dueAt: Date): Promise<void>;
  /** Tickets whose receipts are due, each claimed for `claimMs`. */
  claimTickets(at: Date, claimMs: number, limit: number): Promise<KeptTicket[]>;
  ticketsDone(ticketIds: readonly string[]): Promise<void>;
  /** Forgets pushes and tickets older than `before`. */
  forgetBefore(before: Date): Promise<void>;
  /** The once-a-day claim: true for the first call for that group, day and kind. */
  claimDay(groupId: string, day: string, kind: DayKind): Promise<boolean>;
}

const SettingsRow = z.object({
  friends_check_ins: z.boolean(),
  friends_training_now: z.boolean(),
  quiet_on: z.boolean(),
  quiet_from: z.number().int(),
  quiet_to: z.number().int(),
});

const ListenerRow = SettingsRow.extend({
  person_id: z.string().refine(isPersonId),
  member_id: z.string(),
  muted: z.boolean(),
  agreed: z.boolean(),
  erasing: z.boolean(),
  blocks_about: z.boolean(),
  blocked_by_about: z.boolean(),
});

const TokenRow = z.object({ person_id: z.string().refine(isPersonId), token: z.string() });
const TicketRow = z.object({ ticket_id: z.string(), person_id: z.string().refine(isPersonId), token: z.string() });
const LOCK_PERSON = "SELECT pg_advisory_xact_lock(hashtextextended('fourteen.pushes:' || $1::text, 0))";

function settingsOfRow(row: z.infer<typeof SettingsRow>): PersonSettings {
  const quiet = row.quiet_on ? { from: row.quiet_from, to: row.quiet_to } : null;
  return { friendsCheckIns: row.friends_check_ins, friendsTrainingNow: row.friends_training_now, quiet };
}

const SETTINGS_COLUMNS = 'friends_check_ins, friends_training_now, quiet_on, quiet_from, quiet_to';

async function setSettings(db: Db, personId: PersonId, change: SettingsChange): Promise<PersonSettings> {
  const { friendsCheckIns, friendsTrainingNow = null, quiet } = change;
  const result = await db.query(
    `UPDATE people SET friends_check_ins = $2, quiet_on = $3,
            quiet_from = coalesce($4, quiet_from), quiet_to = coalesce($5, quiet_to),
            friends_training_now = coalesce($6, friends_training_now)
      WHERE id = $1 RETURNING ${SETTINGS_COLUMNS}`,
    [personId, friendsCheckIns, quiet !== null, quiet?.from ?? null, quiet?.to ?? null, friendsTrainingNow],
  );
  return settingsOfRow(SettingsRow.parse(result.rows[0]));
}

async function putToken(db: Db, personId: PersonId, token: string, platform: Platform, at: Date): Promise<void> {
  await db.transaction(async (tx) => {
    await tx.query(
      `INSERT INTO push_tokens (token, person_id, platform, updated_at) VALUES ($1, $2, $3, $4)
       ON CONFLICT (token) DO UPDATE SET person_id = EXCLUDED.person_id, platform = EXCLUDED.platform, updated_at = EXCLUDED.updated_at`,
      [token, personId, platform, at],
    );
    await tx.query(
      `DELETE FROM push_tokens WHERE person_id = $1 AND token NOT IN
         (SELECT token FROM push_tokens WHERE person_id = $1 ORDER BY updated_at DESC, token LIMIT $2)`,
      [personId, TOKENS_A_PERSON],
    );
  });
}

async function tokensOf(db: Db, personIds: readonly PersonId[]): Promise<ReadonlyMap<PersonId, readonly string[]>> {
  if (personIds.length === 0) return new Map();
  const result = await db.query('SELECT person_id, token FROM push_tokens WHERE person_id = ANY($1::text[]) ORDER BY token', [
    [...personIds],
  ]);
  const rows = result.rows.map((row) => TokenRow.parse(row));
  return new Map(personIds.map((id) => [id, rows.filter((row) => row.person_id === id).map((row) => row.token)]));
}

async function listenersIn(db: Db, groupId: string, about: PersonId | null): Promise<Listener[]> {
  const result = await db.query(
    `SELECT m.person_id, m.id AS member_id, m.muted, p.friends_check_ins, p.friends_training_now, p.quiet_on, p.quiet_from, p.quiet_to,
            EXISTS (SELECT 1 FROM consents c WHERE c.person_id = m.person_id AND c.version = ANY($2::text[])
                      AND c.automatos_recorded_at IS NOT NULL) AS agreed,
            (p.erasing_at IS NOT NULL) AS erasing,
            EXISTS (SELECT 1 FROM blocks b WHERE b.blocker_id = m.person_id AND b.blocked_id = $3) AS blocks_about,
            EXISTS (SELECT 1 FROM blocks b WHERE b.blocker_id = $3 AND b.blocked_id = m.person_id) AS blocked_by_about
       FROM members m JOIN people p ON p.id = m.person_id
      WHERE m.group_id = $1 AND m.left_at IS NULL
      ORDER BY m.joined_at, m.id`,
    [groupId, [...GATE_CONSENT_VERSIONS], about],
  );
  return result.rows.map((row) => {
    const parsed = ListenerRow.parse(row);
    return {
      personId: parsed.person_id,
      memberId: parsed.member_id,
      muted: parsed.muted,
      settings: settingsOfRow(parsed),
      agreed: parsed.agreed,
      erasing: parsed.erasing,
      blocksAbout: parsed.blocks_about,
      blockedByAbout: parsed.blocked_by_about,
    };
  });
}

async function claim(db: Db, ask: Claim): Promise<boolean> {
  return db.transaction(async (tx) => {
    await tx.query(LOCK_PERSON, [ask.personId]);
    const held = await tx.query(
      `SELECT count(*) FILTER (WHERE day = $2)::int AS today,
              count(*) FILTER (WHERE kind = $4 AND sent_at > $3)::int AS recent
         FROM pushes WHERE person_id = $1`,
      [ask.personId, ask.day, new Date(ask.at.getTime() - (ask.gapMs ?? 0)), ask.kind],
    );
    const counts = z.object({ today: z.number().int(), recent: z.number().int() }).parse(held.rows[0]);
    if (counts.today >= ask.cap || (ask.gapMs !== null && counts.recent > 0)) return false;
    await tx.query('INSERT INTO pushes (id, person_id, kind, day, sent_at) VALUES ($1, $2, $3, $4, $5)', [
      randomUUID(),
      ask.personId,
      ask.kind,
      ask.day,
      ask.at,
    ]);
    return true;
  });
}

async function keepTickets(db: Db, tickets: readonly KeptTicket[], dueAt: Date): Promise<void> {
  for (const ticket of tickets) {
    await db.query(
      `INSERT INTO push_tickets (ticket_id, person_id, token, receipt_due_at) VALUES ($1, $2, $3, $4)
       ON CONFLICT (ticket_id) DO NOTHING`,
      [ticket.ticketId, ticket.personId, ticket.token, dueAt],
    );
  }
}

async function claimTickets(db: Db, at: Date, claimMs: number, limit: number): Promise<KeptTicket[]> {
  const result = await db.query(
    `UPDATE push_tickets SET claimed_at = $1
      WHERE ticket_id IN (SELECT ticket_id FROM push_tickets
                           WHERE receipt_due_at <= $1 AND (claimed_at IS NULL OR claimed_at < $2)
                           ORDER BY receipt_due_at LIMIT $3 FOR UPDATE SKIP LOCKED)
     RETURNING ticket_id, person_id, token`,
    [at, new Date(at.getTime() - claimMs), limit],
  );
  return result.rows.map((row) => {
    const parsed = TicketRow.parse(row);
    return { ticketId: parsed.ticket_id, personId: parsed.person_id, token: parsed.token };
  });
}

function runner(db: Db) {
  return async (text: string, params: readonly unknown[]): Promise<void> => {
    await db.query(text, params);
  };
}

export function createPushStore(db: Db): PushStore {
  const run = runner(db);
  return Object.freeze({
    putToken: (personId: PersonId, token: string, platform: Platform, at: Date) => putToken(db, personId, token, platform, at),
    deleteToken: (personId: PersonId, token: string) => run('DELETE FROM push_tokens WHERE token = $1 AND person_id = $2', [token, personId]),
    dropToken: (token: string) => run('DELETE FROM push_tokens WHERE token = $1', [token]),
    tokensOf: (personIds: readonly PersonId[]) => tokensOf(db, personIds),
    settingsOf: async (personId: PersonId): Promise<PersonSettings> => {
      const result = await db.query(`SELECT ${SETTINGS_COLUMNS} FROM people WHERE id = $1`, [personId]);
      return settingsOfRow(SettingsRow.parse(result.rows[0]));
    },
    setSettings: (personId: PersonId, change: SettingsChange) => setSettings(db, personId, change),
    listenersIn: (groupId: string, about: PersonId | null) => listenersIn(db, groupId, about),
    claim: (ask: Claim) => claim(db, ask),
    keepTickets: (tickets: readonly KeptTicket[], dueAt: Date) => keepTickets(db, tickets, dueAt),
    claimTickets: (at: Date, claimMs: number, limit: number) => claimTickets(db, at, claimMs, limit),
    ticketsDone: (ids: readonly string[]) => run('DELETE FROM push_tickets WHERE ticket_id = ANY($1::text[])', [[...ids]]),
    forgetBefore: async (before: Date): Promise<void> => {
      await run('DELETE FROM pushes WHERE sent_at < $1', [before]);
      await run('DELETE FROM push_tickets WHERE receipt_due_at < $1', [before]);
    },
    claimDay: async (groupId: string, day: string, kind: DayKind): Promise<boolean> => {
      const result = await db.query(
        'INSERT INTO push_days (group_id, day, kind) VALUES ($1, $2, $3) ON CONFLICT DO NOTHING RETURNING group_id',
        [groupId, day, kind],
      );
      return result.rows.length > 0;
    },
  });
}
