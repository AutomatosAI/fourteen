// The report call (docs/api.md POST /v1/reports) through the one client, its answer parsed by zod:
// both bodies, an item in the group chat ({ itemId, reason, note? }) and a coach's private reply
// ({ coach, replyId, reason, note? }). A note left empty is not sent. 201 (a new report) and 200
// (already reported) both answer the report's id.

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
export function reportBody({ target, reason, note }: Report): Readonly<Record<string, string>> {
  const words = note.trim();
  const said: Readonly<Record<string, string>> = words === '' ? {} : { note: words };
  return target.kind === 'item'
    ? { itemId: target.itemId, reason, ...said }
    : { coach: target.coach, replyId: target.replyId, reason, ...said };
}

export function sendReport(client: ApiClient, report: Report): Promise<ReportAnswer> {
  return client.request(reportRoutes.report, {
    body: reportBody(report),
    schema: ReportAnswerSchema,
  });
}
