// The surface audit's list (surfaces.test.ts, R15): every product file that shows a send marker
// (support/surfaces.ts), with exactly its markers and how it carries the AI label: the files its
// render reaches the AiLabel through, or the surfaces it is used only inside. Each entry carries its
// reason; one that is gone fails the audit.
//
// Fourteen has no way to talk to an AI yet, so the list is empty and the audit's scan proves it: a
// composer or a hold-to-talk added later fails until it is listed here with its label path. The
// AI label (one muted caption, product rule 10) arrives with the first AI reply, and Report this
// with it; the template's ReportSheet and its list went with Automatos Go's threads.

import { frozen } from './types';

/**
 * A surface's way to the label: the files after it, in render order, the last of which renders
 * AiLabel itself (an empty path: the surface renders it). One path per branch that can send.
 */
export type LabelPath = readonly string[];

export type SendSurface = Readonly<{
  file: string;
  sends: readonly string[];
  reason: string;
}> &
  (
    | Readonly<{ labels: readonly LabelPath[]; inside?: never }>
    | Readonly<{ inside: readonly string[]; labels?: never }>
  );

/** Every product file that shows a send marker, and exactly its markers. None yet. */
export const SEND_SURFACES: readonly SendSurface[] = frozen([]);
