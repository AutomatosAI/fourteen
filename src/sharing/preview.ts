// What a friend sees of the person under each switch of What the group sees (US-117): the line,
// or that they see nothing. The check-in line is the timeline's own wording with an example
// session; the dry days line carries the person's real count when Today has it. Pure.

import { SHARING_COPY } from './strings';

export type PreviewInput = Readonly<{
  /** The person's display name; null until it is read. */
  name: string | null;
  /** The person's dry days this season (GET /v1/today `dry.seasonDays`); null until read. */
  seasonDays: number | null;
}>;

/** While the switch is on, what a friend sees; while it is off, that they see nothing. */
export function checkInPreview(on: boolean, input: PreviewInput): string {
  return on ? SHARING_COPY.checkInLine(input.name ?? SHARING_COPY.you) : SHARING_COPY.notShared;
}

export function dryDaysPreview(on: boolean, input: PreviewInput): string {
  if (!on) return SHARING_COPY.notShared;
  return SHARING_COPY.dryDaysLine(input.name ?? SHARING_COPY.you, input.seasonDays ?? 0);
}

/** The score board line, under the first two switches while either is off; null while both on. */
export function scoreBoardNote(checkIns: boolean, dryDays: boolean): string | null {
  return checkIns && dryDays ? null : SHARING_COPY.offTheScoreBoard;
}
