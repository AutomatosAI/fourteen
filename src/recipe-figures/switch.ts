// Settings → Show calories on recipes (PRD-005 US-507): a switch kept on the phone, in the encrypted
// store, on until the person turns it off. Off, no recipe shows its figure and none is asked for.
// Nothing about it is ever sent. Leaving the session clears it with the rest of the store
// (src/session/leave.ts), so it is on again for whoever signs in next. Pure.

import { z } from 'zod';

export const SHOW_FIGURES_STORAGE_KEY = 'fourteen.show-figures';

export const ShowFiguresSchema = z.object({ on: z.boolean() });
export type ShowFigures = z.infer<typeof ShowFiguresSchema>;

export const FIGURES_ON: ShowFigures = Object.freeze({ on: true });
