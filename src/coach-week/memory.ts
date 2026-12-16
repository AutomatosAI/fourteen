// "Let coaches see my week" (US-305) is a switch kept on the phone, in the encrypted store, off
// until the person turns it on. It is never sent: a turn with no `week` is one without it. Leaving
// the session clears it with the rest of the store (src/session/leave.ts). Pure.

import { z } from 'zod';

export const COACH_WEEK_STORAGE_KEY = 'fourteen.coach-week';

export const CoachWeekSwitchSchema = z.object({ on: z.boolean() });
export type CoachWeekSwitch = z.infer<typeof CoachWeekSwitchSchema>;

export const WEEK_OFF: CoachWeekSwitch = Object.freeze({ on: false });
