// A report (signed in, behind the consent gate). docs/api.md, "Report".
//
// POST /v1/reports   { itemId, reason, note? }            an item in the group chat the caller can read
//                    { coach, replyId, reason, note? }    a coach's reply in the caller's private thread
//                    { target: { type: "book", id }, reason, note? }
//                                                         a workout or recipe in the caller's book or
//                                                         their group's, as they see it
//                    { target: { type: "team", id }, reason, note? }
//                                                         a team in the league the caller's group plays
//                                                         (leagues/), by its id there
//                    { target: { type: "library", id }, reason, note? }
//                                                         a recipe or a workout in the library
//                                                         (book/library-store.ts); no group is needed
//                    { target: { type: "together", id }, reason, note? }
//                                                         a room's workout (PRD-009; together/view.ts)
//                    { target: { type: "dinners", id }, reason, note? }
//                                                         a group's dinners for a week (PRD-009;
//                                                         dinners/group-lines.ts)
//
// A group item is kept here with its words as they stood (safety/find-item.ts finds it), and its
// picture when it has one (photos/report-picture.ts), for as long as the report is kept; a book item
// or a library one with every text in it, and its writer when a coach wrote it; a team with its group's name as it
// is now, and no more: which group it is is never kept with it. A private
// reply is passed on to Automatos's report route for the person, and kept here with no words. 201
// with the report's id; 200 with the same id when the person already reported that item. At most
// `reportsPerHour` a person in any hour (429 limit_reached). After the answer, the named contact's
// webhook is told (when set). No words, note or name are logged.
//
// A person in several groups: the item (or a group's book item) is looked for in the group `?group=`
// names, else in each of their groups, the one joined first first (routes/which-group.ts).

import { createHash } from 'node:crypto';

import type { Request, Response } from 'express';
import { z } from 'zod';

import { AutomatosError, isBusy } from '../automatos/index.js';
import { coachSchema, hasCoach } from '../chat/coaches.js';
import { logAutomatosFailure } from '../chat/private-turn.js';
import type { AppDeps } from '../deps.js';
import { bodyOf } from '../http/body.js';
import { personOf } from '../http/consent-gate.js';
import {
  automatosBusy,
  invalidRequest,
  itemNotFound,
  libraryItemNotFound,
  noGroup,
  reportLimitReached,
  reportUnavailable,
} from '../http/failure.js';
import { requestIdOf } from '../http/request-id.js';
import { errorKindOf } from '../logger.js';
import type { PersonId } from '../people/ids.js';
import type { Person } from '../people/store.js';
import { WebhookError, type ReportNotice } from '../safety/webhook.js';
import { findItem, type Found, type ItemDeps } from '../safety/find-item.js';
import { REPORT_REASONS, type Kept, type NewReport, type ReportTarget } from '../safety/reports-store.js';
import { libraryId } from '../book/library-store.js';
import { reportTextsOf } from '../dinners/group-lines.js';
import { groupBookFor, reportWordsOf } from '../book/view.js';
import type { BookItem, Writer } from '../book/store.js';
import { reportedPictureOf } from '../photos/report-picture.js';
import { reportedRoomFor } from '../together/view.js';
import { inGroupOrRefuse } from './chat.js';
import { chosenOf, groupAskOf, type GroupAsk } from './which-group.js';
import type { Membership } from '../groups/several.js';

type Deps = ItemDeps & Pick<AppDeps, 'safety' | 'later' | 'photos' | 'leagues'>;

const HOUR_MS = 3_600_000;
const MS_PER_SECOND = 1000;
export const NOTE_MAX_CHARS = 500;

const common = { reason: z.enum(REPORT_REASONS), note: z.string().trim().max(NOTE_MAX_CHARS).optional() };
const ItemBody = z.strictObject({ itemId: z.string().min(1).max(256), ...common });
const ReplyBody = z.strictObject({ coach: coachSchema, replyId: z.uuid(), ...common });
const BookBody = z.strictObject({ target: z.strictObject({ type: z.literal('book'), id: z.uuid() }), ...common });
const TeamBody = z.strictObject({ target: z.strictObject({ type: z.literal('team'), id: z.uuid() }), ...common });
const LibraryBody = z.strictObject({ target: z.strictObject({ type: z.literal('library'), id: libraryId }), ...common });
const TogetherBody = z.strictObject({ target: z.strictObject({ type: z.literal('together'), id: z.uuid() }), ...common });
const DinnersBody = z.strictObject({ target: z.strictObject({ type: z.literal('dinners'), id: z.uuid() }), ...common });
const ReportBody = z.union([ItemBody, ReplyBody, BookBody, TeamBody, LibraryBody, TogetherBody, DinnersBody]);

type Common = Pick<NewReport, 'reporter' | 'reason' | 'note' | 'at'>;

async function refuseOverLimit(deps: Deps, personId: PersonId, at: Date): Promise<void> {
  const made = await deps.safety.reports.madeSince(personId, new Date(at.getTime() - HOUR_MS));
  const [oldest] = made;
  if (made.length < deps.safety.reportsPerHour || oldest === undefined) return;
  throw reportLimitReached(Math.max(1, Math.ceil((oldest.getTime() + HOUR_MS - at.getTime()) / MS_PER_SECOND)));
}

type Made = Kept & Readonly<{ target: ReportTarget }>;

/** The groups a report looks in: the one named, else every one of the person's; 404 no_group in none. */
async function groupsToSearch(deps: Deps, person: Person, ask: GroupAsk): Promise<Membership[]> {
  const memberships = await deps.groups.membershipsOf(person.id);
  if (memberships.length === 0) throw noGroup();
  return ask.groupId === null ? memberships : [chosenOf(memberships, ask)];
}

async function reportItem(deps: Deps, person: Person, itemId: string, base: Common, res: Response, ask: GroupAsk): Promise<Made> {
  for (const membership of await groupsToSearch(deps, person, ask)) {
    const group = await inGroupOrRefuse(deps, person, { groupId: membership.groupId, write: false });
    const found = await findItem(deps, group.reader, itemId, requestIdOf(res));
    if (found !== null) return keepItem(deps, group.reader.groupId, found, base);
  }
  throw itemNotFound();
}

async function keepItem(deps: Deps, groupId: string, found: Found, base: Common): Promise<Made> {
  const picture = await reportedPictureOf(deps, { groupId, target: found.target, targetId: found.targetId });
  const kept = await deps.safety.reports.add({ ...base, groupId, automatosStatus: null, ...found }, picture);
  return { ...kept, target: found.target };
}

async function reportReply(deps: Deps, body: z.infer<typeof ReplyBody>, base: Common, res: Response): Promise<Made> {
  const earlier = await deps.safety.reports.existing(base.reporter, 'private_reply', body.replyId);
  if (earlier !== null) return { reportId: earlier, created: false, target: 'private_reply' };
  let status;
  try {
    status = await deps.automatos.reportReply({ personId: base.reporter, messageId: body.replyId, reason: base.reason, note: base.note });
  } catch (error) {
    if (!(error instanceof AutomatosError)) throw error;
    logAutomatosFailure(deps, 'report', error, requestIdOf(res));
    throw isBusy(error) ? automatosBusy(error.retryAfterSeconds ?? 1) : reportUnavailable();
  }
  if (status === 'not_found') throw itemNotFound();
  const reply = { groupId: null, target: 'private_reply', targetId: body.replyId, authorPersonId: null, words: null } as const;
  const kept = await deps.safety.reports.add({ ...base, ...reply, authorCoach: body.coach, automatosStatus: status });
  return { ...kept, target: 'private_reply' };
}

type Book = Readonly<{ groupId: string; items: readonly BookItem[] }>;

/** The books a report looks in: the named group's, else each of the person's groups', join order. */
async function booksToSearch(deps: Deps, person: Person, ask: GroupAsk): Promise<Book[]> {
  const asks = ask.groupId === null ? (await deps.groups.membershipsOf(person.id)).map((one) => ({ groupId: one.groupId, write: false })) : [ask];
  const books = await Promise.all(asks.map((groupAsk) => groupBookFor(deps, person, groupAsk)));
  return books.flatMap((book) => (book === null ? [] : [{ groupId: book.reader.groupId, items: book.items }]));
}

/** The book item and the group the report names it in (the first searched for one of the person's
 * own; null in none). */
async function bookItemFor(deps: Deps, person: Person, id: string, ask: GroupAsk): Promise<Readonly<{ item: BookItem; groupId: string | null }>> {
  const own = await deps.chat.book.itemOf(id);
  const books = await booksToSearch(deps, person, ask);
  if (own?.personId === person.id) return { item: own, groupId: books[0]?.groupId ?? null };
  for (const book of books) {
    const shared = book.items.find((one) => one.id === id);
    if (shared !== undefined) return { item: shared, groupId: book.groupId };
  }
  throw itemNotFound();
}

const coachOf = (by: Writer | null): 'trainer' | 'chef' | null => (by === 'app' ? null : by);

async function reportBook(deps: Deps, person: Person, id: string, base: Common, ask: GroupAsk): Promise<Made> {
  const { item, groupId } = await bookItemFor(deps, person, id, ask);
  const kept = await deps.safety.reports.add({
    ...base,
    groupId,
    target: 'book',
    targetId: item.id,
    authorPersonId: item.personId,
    authorCoach: coachOf(item.by),
    words: reportWordsOf(item.content),
    automatosStatus: null,
  });
  return { ...kept, target: 'book' };
}

/** An item of the library, the same for everyone: no group and no person goes with it. */
async function reportLibrary(deps: Deps, id: string, base: Common): Promise<Made> {
  const item = await deps.chat.bookLibrary.one(id);
  if (item === null) throw libraryItemNotFound();
  const kept = await deps.safety.reports.add({
    ...base,
    groupId: null,
    target: 'library',
    targetId: item.id,
    authorPersonId: null,
    authorCoach: coachOf(item.by),
    words: reportWordsOf(item.content),
    automatosStatus: null,
  });
  return { ...kept, target: 'library' };
}

/** A team's name, looked for in the league of the group named, else of each of the person's groups. */
async function reportTeam(deps: Deps, person: Person, id: string, base: Common, ask: GroupAsk): Promise<Made> {
  const teamId = id.toLowerCase();
  for (const { groupId } of await groupsToSearch(deps, person, ask)) {
    const words = await deps.leagues.teamNameFor(groupId, teamId);
    if (words === null) continue;
    const team = { groupId, target: 'team', targetId: teamId, authorPersonId: null, authorCoach: null, words, automatosStatus: null } as const;
    return { ...(await deps.safety.reports.add({ ...base, ...team })), target: 'team' };
  }
  throw itemNotFound();
}

/** A room's workout, by the room the person can read now or was in within the hour (together/view.ts): never who opened it. */
async function reportTogether(deps: Deps, person: Person, id: string, base: Common, ask: GroupAsk): Promise<Made> {
  const roomId = id.toLowerCase();
  const room = await reportedRoomFor(deps, person.id, roomId, await groupsToSearch(deps, person, ask), base.at);
  if (room === null) throw itemNotFound();
  const { groupId, content, writer } = room;
  const words = { authorPersonId: null, authorCoach: coachOf(writer), words: reportWordsOf(content), automatosStatus: null };
  return { ...(await deps.safety.reports.add({ ...base, groupId, target: 'together', targetId: roomId, ...words })), target: 'together' };
}

/** A group's dinners for a week, as the reader sees them (dinners/group-lines.ts): not the ones shared
 * by someone apart from them. No name of who added a line goes with it. The words can change under one id
 * (a thing added, a week replaced), so a repeat is one of the same words: others are a report of their own. */
async function reportDinners(deps: Deps, person: Person, id: string, base: Common, ask: GroupAsk): Promise<Made> {
  for (const { groupId } of await groupsToSearch(deps, person, ask)) {
    const shared = await deps.chat.dinners.group.byId(groupId, id);
    const apart = await deps.safety.blocks.apartIn(person.id, groupId);
    if (shared === null || apart.has(shared.sharerId)) continue;
    const roster = await deps.chat.rooms.rosterOf(groupId);
    const authorPersonId = roster.find((entry) => entry.memberId === shared.sharerId)?.personId ?? null;
    const words = reportTextsOf(shared, apart);
    const targetId = `${shared.id}:${createHash('sha256').update(words).digest('base64url')}`;
    const dinners = { groupId, target: 'dinners', targetId, authorPersonId, authorCoach: coachOf(shared.by) } as const;
    const kept = await deps.safety.reports.add({ ...base, ...dinners, words, automatosStatus: null });
    return { ...kept, target: 'dinners' };
  }
  throw itemNotFound();
}

type Asked = Readonly<{ body: z.infer<typeof ReportBody>; ask: GroupAsk }>;

async function reportOf(deps: Deps, person: Person, { body, ask }: Asked, base: Common, res: Response): Promise<Made> {
  if ('itemId' in body) return reportItem(deps, person, body.itemId, base, res, ask);
  if (!('target' in body)) return reportReply(deps, body, base, res);
  const { type, id } = body.target;
  if (type === 'team') return reportTeam(deps, person, id, base, ask);
  if (type === 'library') return reportLibrary(deps, id, base);
  if (type === 'together') return reportTogether(deps, person, id, base, ask);
  if (type === 'dinners') return reportDinners(deps, person, id, base, ask);
  return reportBook(deps, person, id, base, ask);
}

function tellContact(deps: Deps, notice: ReportNotice): void {
  const { webhook } = deps.safety;
  if (webhook === null) return;
  deps.later.run('report-webhook', async () => {
    try {
      await webhook.post(notice);
    } catch (error) {
      const kind = error instanceof WebhookError ? error.kind : errorKindOf(error);
      deps.log.warn('report.webhook_failed', { kind, ...(error instanceof WebhookError && error.status !== null ? { status: error.status } : {}) });
    }
  });
}

export function postReport(deps: Deps) {
  return async (req: Request, res: Response): Promise<void> => {
    const body = bodyOf(ReportBody, req);
    // a coach the server does not have is an unknown name (chat/coaches.ts)
    if ('coach' in body && !hasCoach(deps.coaches, body.coach)) throw invalidRequest();
    const ask: GroupAsk = { ...groupAskOf(req), write: false };
    const person = personOf(res);
    const at = deps.now();
    await refuseOverLimit(deps, person.id, at);
    const note = body.note === undefined || body.note === '' ? null : body.note;
    const base: Common = { reporter: person.id, reason: body.reason, note, at };
    const kept = await reportOf(deps, person, { body, ask }, base, res);
    res.status(kept.created ? 201 : 200).json({ reportId: kept.reportId });
    if (!kept.created) return;
    deps.log.info('report.received', { person: person.id, kind: kept.target, requestId: requestIdOf(res) });
    tellContact(deps, { reportId: kept.reportId, kind: kept.target, reason: body.reason, time: at.toISOString() });
  };
}
