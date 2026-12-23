// What the push routes send and answer (docs/api.md, Push), parsed with zod at the boundary: the
// person's notification settings, and the `data` a push carries, which says where a tap goes.

import { z } from 'zod';

const CLOCK = /^([01]\d|2[0-3]):[0-5]\d$/;
/** "HH:MM" on the group's clock. */
export const ClockSchema = z.string().regex(CLOCK);

export const QuietHoursSchema = z
  .object({ from: ClockSchema, to: ClockSchema })
  .refine((hours) => hours.from !== hours.to, 'from and to differ');
export type QuietHours = z.infer<typeof QuietHoursSchema>;

export const NotificationsSchema = z.object({
  friendsCheckIns: z.boolean(),
  quietHours: QuietHoursSchema.nullable(),
  muted: z.boolean(),
  /** Others starting a workout (PRD-004 US-413): undefined from a server before it, and not sent. */
  friendsTrainingNow: z.boolean().optional().catch(undefined),
});
export type Notifications = z.infer<typeof NotificationsSchema>;

/** The server's defaults (docs/api.md): drawn until the answer is in, never sent on their own. */
export const NOTIFICATIONS_FIRST: Notifications = Object.freeze({
  friendsCheckIns: true,
  quietHours: Object.freeze({ from: '22:00', to: '07:00' }),
  muted: false,
});

/** Every kind the server pushes (docs/api.md, What is pushed; PRD-002 added three, PRD-004 three, PRD-009 the last). */
export const PUSH_KINDS = [
  'mention',
  'message',
  'check_in',
  'pint',
  'round_up',
  'trained_today',
  'challenge_set',
  'cheer',
  'plan',
  'training_now',
  'big_night',
  'league_crown',
  'together',
] as const;

/** The kinds a tap opens Today for (PRD-002: the week's challenge, who's training; PRD-004: now; PRD-009: a room). */
export const TODAY_KINDS: readonly PushKind[] = [
  'challenge_set',
  'plan',
  'training_now',
  'together',
];
/** The kinds a tap opens the League view on Boards for (PRD-004: the league crown). */
export const LEAGUE_KINDS: readonly PushKind[] = ['league_crown'];

/** A push's `data`: its kind, the group it is about and, where there is one, the timeline item. */
export const PushDataSchema = z.object({
  kind: z.enum(PUSH_KINDS),
  groupId: z.string().min(1),
  id: z.string().min(1).optional(),
});
export type PushData = z.infer<typeof PushDataSchema>;
export type PushKind = (typeof PUSH_KINDS)[number];

/** The two platforms the server takes a token for. */
export type PushPlatform = 'ios' | 'android';

/** Only an Expo push token is ever sent (the server refuses anything else). */
const EXPO_TOKEN = /^Expo(nent)?PushToken\[[^\]]+\]$/;

export function isExpoPushToken(token: string): boolean {
  return EXPO_TOKEN.test(token);
}
