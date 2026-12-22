// The report call (docs/api.md POST /v1/reports) through the one client, its answer parsed by zod:
// the seven bodies, an item in the group chat ({ itemId, reason, note? }), a coach's private reply
// ({ coach, replyId, reason, note? }), a workout or recipe in the book ({ target: { type: "book",
// id }, reason, note? }, PRD-002 US-205) or in the library (type "library", PRD-007), a league's
// team (type "team", US-408), a room (type "together") and a group's dinners (type "dinners", PRD-009). A note left empty is not sent. 201 (a new report) and 200 (already
// reported) both answer the report's id.

import type { ApiClient } from '../api/client';
import { reportRoutes } from './routes';
import {
  ReportAnswerSchema,
  type ReportAnswer,
  type ReportReason,
  type ReportTarget,
} from './schemas';

export type Report = Readonly<{ target: ReportTarget; reason: ReportReason; note: string }>;

/** The body the contract names for the target; the note only when there is one. */
export function reportBody({ target, reason, note }: Report): Readonly<Record<string, unknown>> {
  const words = note.trim();
  const said: Readonly<Record<string, string>> = words === '' ? {} : { note: words };
  switch (target.kind) {
    case 'item':
      return { itemId: target.itemId, reason, ...said };
    case 'reply':
      return { coach: target.coach, replyId: target.replyId, reason, ...said };
    case 'book':
    case 'library':
      return { target: { type: target.kind, id: target.itemId }, reason, ...said };
    case 'team':
      return { target: { type: 'team', id: target.teamId }, reason, ...said };
    case 'together':
      return { target: { type: 'together', id: target.roomId }, reason, ...said };
    case 'dinners':
      return { target: { type: 'dinners', id: target.dinnersId }, reason, ...said };
  }
}

export function sendReport(client: ApiClient, report: Report): Promise<ReportAnswer> {
  return client.request(reportRoutes.report, {
    body: reportBody(report),
    schema: ReportAnswerSchema,
  });
}
