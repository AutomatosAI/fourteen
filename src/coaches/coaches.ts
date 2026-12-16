// The five coaches (docs/api.md, Coaches): fixed names in the API, `auto`, `trainer`, `chef`,
// `physio` and `sleep`. Each is an agent in Automatos behind the server; the app knows only the
// name. The app shows only the ones the server has (GET /v1/me `capabilities.coaches`, roster.ts):
// an older server without the field has the first three. Pure.

import { z } from 'zod';

import { routes } from '../navigation/routes';

export const COACHES = Object.freeze(['auto', 'trainer', 'chef', 'physio', 'sleep'] as const);

/** What a server before Physio and Sleep has: the first three, always there. */
export const FIRST_COACHES = Object.freeze(['auto', 'trainer', 'chef'] as const);

export const CoachSchema = z.enum(COACHES);
export type Coach = z.infer<typeof CoachSchema>;

/** A coach from a route's segment; null for anything else. */
export function coachOf(value: unknown): Coach | null {
  const read = CoachSchema.safeParse(value);
  return read.success ? read.data : null;
}

/** The app path of a private thread: /coaches/{coach}. */
export function threadPath(coach: Coach): string {
  return `${routes.coachThread}/${coach}`;
}

/** The thread route's one parameter: the coach it names, or null for anything else. */
export function coachParam(params: Readonly<Record<string, string | string[] | undefined>>) {
  return coachOf(params['coach']);
}
