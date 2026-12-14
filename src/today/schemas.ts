// What the server answers about the season's days (docs/api.md, The season's days), parsed with zod
// at the boundary. Every number Today shows is in these answers: the app never works out a score,
// a streak, a rank or a total (R6, D12). A word the contract does not name (a day's state, the
// streak's, the season's) is refused, so a screen never guesses what a new one means.

import { z } from 'zod';

import { GROUP_MOST } from '../group/schemas';

const DATE = /^\d{4}-\d{2}-\d{2}$/;
export const DaySchema = z.string().regex(DATE);
const StampSchema = z.string().datetime({ offset: true });
const CountSchema = z.number().int().nonnegative();
const DAYS_A_WEEK = 7;

export const DryAnswerSchema = z.enum(['dry', 'drink']);
export type DryAnswer = z.infer<typeof DryAnswerSchema>;

/** A day's dry state in a week or a month (docs/api.md): `off` for a person not doing them. */
export const DayDrySchema = z.enum(['dry', 'drink', 'open', 'missed', 'to_come', 'off']);
export type DayDry = z.infer<typeof DayDrySchema>;

export const StreakStateSchema = z.enum(['running', 'waiting', 'restarts', 'starts']);
export type StreakState = z.infer<typeof StreakStateSchema>;

export const SeasonStateSchema = z.enum(['before', 'running', 'ended']);
export type SeasonState = z.infer<typeof SeasonStateSchema>;

const DryDaySchema = z.object({
  date: DaySchema,
  answer: DryAnswerSchema.nullable(),
  answeredAt: StampSchema.nullable(),
});

const BarSchema = z.object({ done: CountSchema, target: CountSchema });
export type Bar = z.infer<typeof BarSchema>;

export const WeekSchema = z.object({
  number: z.number().int().positive(),
  startsOn: DaySchema,
  endsOn: DaySchema,
  score: CountSchema,
  outOf: CountSchema,
  sessions: z.object({ done: CountSchema, target: CountSchema, met: z.boolean() }),
  days: z
    .array(z.object({ date: DaySchema, dry: DayDrySchema, session: z.boolean() }))
    .max(DAYS_A_WEEK),
});
export type Week = z.infer<typeof WeekSchema>;

export const TrainedSchema = z.object({
  memberId: z.string().min(1),
  displayName: z.string().min(1),
  you: z.boolean(),
  /** null: another member who does not share check-ins (docs/api.md, What the group sees). */
  trained: z.boolean().nullable(),
});
export type Trained = z.infer<typeof TrainedSchema>;

export const TodaySchema = z.object({
  date: DaySchema,
  season: z.object({ state: SeasonStateSchema, startsOn: DaySchema, endsOn: DaySchema }),
  /** The dates a check-in from the person is taken for right now, oldest first (docs/api.md). */
  checkInDays: z.array(DaySchema).max(2),
  dry: z.object({
    doing: z.boolean(),
    today: DryDaySchema.nullable(),
    yesterday: DryDaySchema.extend({ open: z.boolean() }).nullable(),
    streak: z.object({ days: CountSchema, state: StreakStateSchema }),
    seasonDays: CountSchema,
  }),
  week: WeekSchema.nullable(),
  group: z.object({
    people: z.number().int().min(1).max(GROUP_MOST),
    sessions: BarSchema,
    dryDays: BarSchema,
    forfeit: z.string().nullable(),
    trainedToday: z.array(TrainedSchema).max(GROUP_MOST),
  }),
  /** The pint button's next-morning follow-up: waiting when pressed yesterday and not answered. */
  pint: z.object({ followUp: z.object({ pressedAt: StampSchema }).nullable() }),
});
export type Today = z.infer<typeof TodaySchema>;

/** PUT /v1/dry-days/{date}'s answer: the answer as kept, and the server's time of it. */
export const DryDayAnswerSchema = z.object({
  date: DaySchema,
  answer: DryAnswerSchema,
  answeredAt: StampSchema,
});
export type DryDayAnswer = z.infer<typeof DryDayAnswerSchema>;

export const CHECK_IN_TYPES = [
  'strength',
  'run',
  'walk',
  'cycle',
  'swim',
  'hiit',
  'yoga',
  'sport',
  'other',
] as const;
export const CheckInTypeSchema = z.enum(CHECK_IN_TYPES);
export type CheckInType = z.infer<typeof CheckInTypeSchema>;

export const CheckInSchema = z.object({
  date: DaySchema,
  startedAt: StampSchema,
  minutes: z.number().int().positive(),
  type: CheckInTypeSchema,
  source: z.enum(['health', 'manual']),
});
export type CheckIn = z.infer<typeof CheckInSchema>;

export const CheckInAnswerSchema = z.object({ checkIn: CheckInSchema });
