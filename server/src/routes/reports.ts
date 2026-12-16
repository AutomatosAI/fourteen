// A report (signed in, behind the consent gate). docs/api.md, "Report".
//
// POST /v1/reports   { itemId, reason, note? }            an item in the group chat the caller can read
//                    { coach, replyId, reason, note? }    a coach's reply in the caller's private thread
//                    { target: { type: "book", id }, reason, note? }
//                                                         a workout or recipe in the caller's book or
//                                                         their group's, as they see it
//
// A group item is kept here with its words as they stood (safety/find-item.ts finds it), and its
// picture when it has one (photos/report-picture.ts), for as long as the report is kept; a book item
// with every text in it, and its writer when a coach wrote it. A private
// reply is passed on to Automatos's report route for the person, and kept here with no words. 201
// with the report's id; 200 with the same id when the person already reported that item. At most
// `reportsPerHour` a person in any hour (429 limit_reached). After the answer, the named contact's
// webhook is told (when set). No words, note or name are logged.

import type { Request, Response } from 'express';
import { z } from 'zod';

import { AutomatosError, isBusy } from '../automatos/index.js';
import { coachSchema, hasCoach } from '../chat/coaches.js';
import { logAutomatosFailure } from '../chat/private-turn.js';
import type { AppDeps } from '../deps.js';
import { bodyOf } from '../http/body.js';
import { personOf } from '../http/consent-gate.js';
import { automatosBusy, invalidRequest, itemNotFound, reportLimitReached, reportUnavailable } from '../http/failure.js';
import { requestIdOf } from '../http/request-id.js';
import { errorKindOf } from '../logger.js';
import type { PersonId } from '../people/ids.js';
import type { Person } from '../people/store.js';
import { WebhookError, type ReportNotice } from '../safety/webhook.js';
import { findItem, type ItemDeps } from '../safety/find-item.js';
import { REPORT_REASONS, type Kept, type NewReport, type ReportTarget } from '../safety/reports-store.js';
import { groupBookFor, reportWordsOf } from '../book/view.js';
import { reportedPictureOf } from '../photos/report-picture.js';
import { inGroupOrRefuse } from './chat.js';

type Deps = ItemDeps & Pick<AppDeps, 'safety' | 'later' | 'photos'>;

const HOUR_MS = 3_600_000;
const MS_PER_SECOND = 1000;
export const NOTE_MAX_CHARS = 500;

const common = { reason: z.enum(REPORT_REASONS), note: z.string().trim().max(NOTE_MAX_CHARS).optional() };
const ItemBody = z.strictObject({ itemId: z.string().min(1).max(256), ...common });
const ReplyBody = z.strictObject({ coach: coachSchema, replyId: z.uuid(), ...common });
const BookBody = z.strictObject({ target: z.strictObject({ type: z.literal('book'), id: z.uuid() }), ...common });
const ReportBody = z.union([ItemBody, ReplyBody, BookBody]);

type Common = Pick<NewReport, 'reporter' | 'reason' | 'note' | 'at'>;

async function refuseOverLimit(deps: Deps, personId: PersonId, at: Date): Promise<void> {
  const made = await deps.safety.reports.madeSince(personId, new Date(at.getTime() - HOUR_MS));
  const [oldest] = made;
  if (made.length < deps.safety.reportsPerHour || oldest === undefined) return;
  throw reportLimitReached(Math.max(1, Math.ceil((oldest.getTime() + HOUR_MS - at.getTime()) / MS_PER_SECOND)));
}

type Made = Kept & Readonly<{ target: ReportTarget }>;

async function reportItem(deps: Deps, person: Person, itemId: string, base: Common, res: Response): Promise<Made> {
  const group = await inGroupOrRefuse(deps, person);
  const found = await findItem(deps, group.reader, itemId, requestIdOf(res));
  if (found === null) throw itemNotFound();
  const groupId = group.reader.groupId;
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

async function reportBook(deps: Deps, person: Person, id: string, base: Common): Promise<Made> {
  const group = await groupBookFor(deps, person);
  const own = await deps.chat.book.itemOf(id);
  const item = own?.personId === person.id ? own : (group?.items.find((one) => one.id === id) ?? null);
  if (item === null) throw itemNotFound();
  const authorCoach = item.by === 'trainer' || item.by === 'chef' ? item.by : null;
  const kept = await deps.safety.reports.add({
    ...base,
    groupId: group?.reader.groupId ?? null,
    target: 'book',
    targetId: item.id,
    authorPersonId: item.personId,
    authorCoach,
    words: reportWordsOf(item.content),
    automatosStatus: null,
  });
  return { ...kept, target: 'book' };
}

async function reportOf(deps: Deps, person: Person, body: z.infer<typeof ReportBody>, base: Common, res: Response): Promise<Made> {
  if ('itemId' in body) return reportItem(deps, person, body.itemId, base, res);
  if ('target' in body) return reportBook(deps, person, body.target.id, base);
  return reportReply(deps, body, base, res);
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
    const person = personOf(res);
    const at = deps.now();
    await refuseOverLimit(deps, person.id, at);
    const note = body.note === undefined || body.note === '' ? null : body.note;
    const base: Common = { reporter: person.id, reason: body.reason, note, at };
    const kept = await reportOf(deps, person, body, base, res);
    res.status(kept.created ? 201 : 200).json({ reportId: kept.reportId });
    if (!kept.created) return;
    deps.log.info('report.received', { person: person.id, kind: kept.target, requestId: requestIdOf(res) });
    tellContact(deps, { reportId: kept.reportId, kind: kept.target, reason: body.reason, time: at.toISOString() });
  };
}
