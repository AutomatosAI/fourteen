// What a report sends and answers (docs/api.md POST /v1/reports), parsed with zod at the boundary.

import { z } from 'zod';

export const REPORT_REASONS = ['harmful', 'offensive', 'inaccurate', 'privacy', 'other'] as const;
export type ReportReason = (typeof REPORT_REASONS)[number];

/** A note is optional and at most this long (characters). */
export const NOTE_MOST = 500;

/** The coaches a private reply can come from (the contract names them by these ids). */
export const COACHES = ['auto', 'trainer', 'chef'] as const;
export type Coach = (typeof COACHES)[number];

/**
 * What is reported: an item in the group chat, a coach's private reply, or a workout or recipe in
 * the book (PRD-002 US-205).
 */
export type ReportTarget =
  | Readonly<{ kind: 'item'; itemId: string }>
  | Readonly<{ kind: 'reply'; coach: Coach; replyId: string }>
  | Readonly<{ kind: 'book'; itemId: string }>;

export const ReportAnswerSchema = z.object({ reportId: z.string().min(1) });
export type ReportAnswer = z.infer<typeof ReportAnswerSchema>;
