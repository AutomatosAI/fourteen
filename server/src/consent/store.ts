// Consent records (server/migrations, table consents): one row per person and wording version.
// Agreeing writes the server's row first; once Automatos has taken the consent record, the row is
// marked. A person has agreed to a version only when both are on record.

import { z } from 'zod';

import type { ClerkUserId } from '../clerk/index.js';
import type { Db, Row } from '../people/db.js';
import { isPersonId, type PersonId } from '../people/ids.js';
import type { Person } from '../people/store.js';

/** The wording of what leaves the phone that a person agrees to now. */
export const CURRENT_CONSENT_VERSION = '2027-03';

/** The wording that first named photos (PRD-002 US-209): "2027-01" with three lines added. The
 * photo routes need it (photos/consent.ts). */
export const PHOTOS_CONSENT_VERSION = '2027-02';

/** The wording that first named the two health figures that can leave the phone (PRD-003 section 8):
 * the weight percent the group sees, and the week's averages a coach can be sent. "2027-02" with
 * lines added. Share as percent and a turn with the week need it (consent/health.ts). */
export const HEALTH_CONSENT_VERSION = '2027-03';

/** The wording that first named steps and distance shared with a group (the activity share): "2027-03"
 * with lines added. Sharing a week's steps or distance needs it (consent/activity.ts). It is not the
 * first run's wording yet: CURRENT_CONSENT_VERSION stays "2027-03", because an app before it reads
 * `consent.current` and would offer neither health switch, and stop new people, while it is newer
 * than its own. A person agrees to it, only its new lines shown, when they first turn a share on. */
export const ACTIVITY_CONSENT_VERSION = '2027-04';

/** The wording that names the week ahead (PRD-004 section 9): the week plan, big nights, dinners and
 * programmes kept, "Count me in" a league, the goal's figure, "training now" and the weekly marks.
 * "2027-04" with lines added. What needs it is refused without it (consent/more.ts), and nobody who
 * has not agreed to it is counted. CURRENT_CONSENT_VERSION stays "2027-03", for the older app. */
export const MORE_CONSENT_VERSION = '2027-05';

/** The wording that names training together and a group's dinners (PRD-009 section 9): "2027-05" with
 * lines added. What shows a person in either is refused without it (consent/shared.ts).
 * CURRENT_CONSENT_VERSION stays "2027-03", for the older app. */
export const SHARED_CONSENT_VERSION = '2027-06';

/**
 * Every wording the gate takes, oldest first. A wording that only ADDS to the one before (2027-02
 * adds photos to 2027-01) leaves the older one taken, so a person who agreed to it is not stopped:
 * they are asked only for what is new, when they first add a photo. A wording that changes or takes
 * away from what a person agreed to starts a new list here, and everyone is asked again.
 */
export const GATE_CONSENT_VERSIONS: readonly string[] = Object.freeze(['2027-01', '2027-02', '2027-03', '2027-04', '2027-05', '2027-06']);

/** Whether `recorded` holds a wording the gate takes that is `first` or later: one that only adds to
 * `first` names everything it named (YYYY-MM sorts as text). */
export function agreedSince(recorded: readonly string[], first: string): boolean {
  return recorded.some((version) => GATE_CONSENT_VERSIONS.includes(version) && version >= first);
}

export type ConsentRecord = Readonly<{ version: string; agreedAt: Date; automatosRecordedAt: Date | null }>;

export type GatedPerson = Readonly<{ person: Person; agreed: boolean }>;

export interface ConsentStore {
  /** The person's latest wording on the server (a later agreement to an older one changes nothing),
   * or null when they have agreed to none. */
  latestFor(personId: PersonId): Promise<ConsentRecord | null>;
  /** Records that the person agreed to `version` at `at`; a second time keeps the first time. */
  agree(personId: PersonId, version: string, at: Date): Promise<ConsentRecord>;
  /** Marks the record as taken by Automatos at `at`. */
  markRecorded(personId: PersonId, version: string, at: Date): Promise<void>;
  /** The Clerk user's person and whether they have agreed to one of `versions` in both places. */
  gate(clerkUserId: ClerkUserId, versions: readonly string[]): Promise<GatedPerson | null>;
  /** The versions the person has agreed to in both places. */
  recordedVersions(personId: PersonId): Promise<readonly string[]>;
}

const ConsentRow = z.object({
  version: z.string(),
  agreed_at: z.date(),
  automatos_recorded_at: z.date().nullable(),
});

const GateRow = z.object({
  id: z.string().refine(isPersonId),
  display_name: z.string().nullable(),
  agreed: z.boolean(),
});

function recordOf(row: Row): ConsentRecord {
  const parsed = ConsentRow.parse(row);
  return { version: parsed.version, agreedAt: parsed.agreed_at, automatosRecordedAt: parsed.automatos_recorded_at };
}

const COLUMNS = 'version, agreed_at, automatos_recorded_at';

async function latestFor(db: Db, personId: PersonId): Promise<ConsentRecord | null> {
  const result = await db.query(
    `SELECT ${COLUMNS} FROM consents WHERE person_id = $1 ORDER BY version DESC LIMIT 1`,
    [personId],
  );
  const [row] = result.rows;
  return row === undefined ? null : recordOf(row);
}

async function agree(db: Db, personId: PersonId, version: string, at: Date): Promise<ConsentRecord> {
  await db.query(
    `INSERT INTO consents (person_id, version, agreed_at) VALUES ($1, $2, $3)
     ON CONFLICT (person_id, version) DO NOTHING`,
    [personId, version, at],
  );
  const result = await db.query(`SELECT ${COLUMNS} FROM consents WHERE person_id = $1 AND version = $2`, [
    personId,
    version,
  ]);
  const [row] = result.rows;
  if (row === undefined) throw new Error('The consent just written could not be read back.');
  return recordOf(row);
}

async function gate(db: Db, clerkUserId: ClerkUserId, versions: readonly string[]): Promise<GatedPerson | null> {
  const result = await db.query(
    `SELECT p.id, p.display_name,
            EXISTS (SELECT 1 FROM consents c
                     WHERE c.person_id = p.id AND c.version = ANY($2::text[]) AND c.automatos_recorded_at IS NOT NULL) AS agreed
       FROM people p
      WHERE p.clerk_user_id = $1`,
    [clerkUserId, [...versions]],
  );
  const [row] = result.rows;
  if (row === undefined) return null;
  const parsed = GateRow.parse(row);
  return { person: { id: parsed.id, displayName: parsed.display_name }, agreed: parsed.agreed };
}

export function createConsentStore(db: Db): ConsentStore {
  return Object.freeze({
    latestFor: (personId: PersonId) => latestFor(db, personId),
    agree: (personId: PersonId, version: string, at: Date) => agree(db, personId, version, at),
    markRecorded: async (personId: PersonId, version: string, at: Date): Promise<void> => {
      await db.query(
        // Never before the agreement, whichever replica's clock wrote it.
        `UPDATE consents SET automatos_recorded_at = GREATEST($3::timestamptz, agreed_at)
          WHERE person_id = $1 AND version = $2 AND automatos_recorded_at IS NULL`,
        [personId, version, at],
      );
    },
    gate: (clerkUserId: ClerkUserId, versions: readonly string[]) => gate(db, clerkUserId, versions),
    recordedVersions: async (personId: PersonId): Promise<readonly string[]> => {
      const result = await db.query(
        'SELECT version FROM consents WHERE person_id = $1 AND automatos_recorded_at IS NOT NULL ORDER BY version',
        [personId],
      );
      return result.rows.map((row) => z.object({ version: z.string() }).parse(row).version);
    },
  });
}
