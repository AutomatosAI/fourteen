// What the server answers about the season's days (docs/api.md, The season's days), parsed with zod
// at the boundary. Every number Today shows is in these answers: the app never works out a score,
// a streak, a rank or a total (R6, D12). A word the contract does not name (a day's state, the
// streak's, the season's) is refused, so a screen never guesses what a new one means.

import { z } from 'zod';

import { SentKindSchema } from '../big-nights/kinds';
import { DinnerTonightSchema } from '../group-dinners/schemas';
import { MemberRefSchema } from '../group/member-ref';
import { GROUP_MOST } from '../group/schemas';
import { PhotoRefSchema } from '../photos/schemas';
import { TogetherTodaySchema } from '../together/schemas';

/** The most presses a week can hold: 30 an hour are kept (docs/api.md, The pint button). */
const PRESSES_MOST = 30 * 24 * 7;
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
    .array(
      z.object({
        date: DaySchema,
        dry: DayDrySchema,
        session: z.boolean(),
        /** Where the day's session came from (PRD-009 US-908); null for none, or when not sent. */
        source: z.enum(['health', 'manual']).nullable().catch(null),
      }),
    )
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

/** A check-in's types (docs/api.md POST /v1/check-ins), as a plan names them too. */
const CHECK_IN_TYPE_NAMES = [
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

/** The week's challenges (PRD-002 US-206): the server picks one from this list each Monday. */
export const CHALLENGE_KINDS = [
  'early_bird',
  'lunch_break',
  'weekend_double',
  'mix_it_up',
  'long_one',
  'four_days',
  'back_to_back',
  'out_the_door',
  'everyone_trains',
] as const;
export const ChallengeKindSchema = z.enum(CHALLENGE_KINDS);
export type ChallengeKind = z.infer<typeof ChallengeKindSchema>;

const ProgressSchema = z.object({ done: CountSchema, target: CountSchema, met: z.boolean() });
export type Progress = z.infer<typeof ProgressSchema>;

/**
 * The week's challenge (docs/api.md GET /v1/today `challenge`): the person's own progress (null
 * for a group challenge), who has done it, the group's progress (for a group challenge) and
 * whether the person may swap it (the owner, once a week, until someone has done it).
 */
export const ChallengeSchema = z.object({
  kind: ChallengeKindSchema,
  endsOn: DaySchema,
  you: ProgressSchema.nullable(),
  doneBy: z.array(MemberRefSchema).max(GROUP_MOST),
  group: ProgressSchema.nullable(),
  canSwap: z.boolean(),
});
export type Challenge = z.infer<typeof ChallengeSchema>;

export const PLAN_PARTS = ['morning', 'midday', 'evening'] as const;
export const PlanPartSchema = z.enum(PLAN_PARTS);
export type PlanPart = z.infer<typeof PlanPartSchema>;

/** Who is training today or tomorrow (PRD-002 US-207): a member, when, and what if they said. */
export const PlanSchema = z.object({
  member: MemberRefSchema,
  part: PlanPartSchema,
  type: z.enum(CHECK_IN_TYPE_NAMES).nullable().catch(null),
});
export type Plan = z.infer<typeof PlanSchema>;

const PlanListSchema = z
  .array(z.unknown())
  .max(GROUP_MOST)
  .transform((values) =>
    values.flatMap((value) => {
      const read = PlanSchema.safeParse(value);
      return read.success ? [read.data] : [];
    }),
  );

export const NO_PLANS = Object.freeze({ today: [], tomorrow: [] });

export const PlansSchema = z.object({ today: PlanListSchema, tomorrow: PlanListSchema });
export type Plans = z.infer<typeof PlansSchema>;

export const TodaySchema = z.object({
  date: DaySchema,
  season: z.object({ state: SeasonStateSchema, startsOn: DaySchema, endsOn: DaySchema }),
  /** The dates a check-in from the person is taken for right now, oldest first (docs/api.md). */
  checkInDays: z.array(DaySchema).max(2),
  /** The picture on the person's check-in of today (US-209); null for none, or a server without it. */
  checkInPhoto: PhotoRefSchema.nullable().catch(null),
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
  /**
   * The pint button's next-morning follow-up: waiting when pressed yesterday and not answered. And
   * the presses in the last seven days across the person's groups, for the offer card (PRD-003
   * US-306): absent from an older server, or not readable, it reads as not sent.
   */
  pint: z.object({
    followUp: z.object({ pressedAt: StampSchema }).nullable(),
    lastSevenDays: z.number().int().min(0).max(PRESSES_MOST).optional().catch(undefined),
  }),
  /**
   * PRD-002 part B. Each reads as nothing when absent or not readable, so a server without them,
   * or a challenge of a kind this version does not know, never breaks Today. The challenges done
   * read as null (not 0) when not sent, so Me hides the tile rather than show a 0 it was not told.
   */
  challenge: ChallengeSchema.nullable().catch(null),
  challengesDone: CountSchema.nullable().catch(null),
  plans: PlansSchema.catch(NO_PLANS),
  /** The others who started a workout in the last 90 minutes (PRD-004 US-413); [] when not sent. */
  trainingNow: z.array(MemberRefSchema).max(GROUP_MOST).catch([]),
  /** The person's own big night today, told to one of their groups (PRD-004 US-403); else null. */
  bigNight: z.object({ kind: SentKindSchema }).nullable().catch(null),
  /** The group's room, one the person is in or could join (PRD-009 US-903); null for none. */
  together: TogetherTodaySchema.nullable().catch(null),
  /** Tonight's dinner when the group shares the week's (PRD-009 US-904); null for none. */
  dinnerTonight: DinnerTonightSchema.nullable().catch(null),
});
export type Today = z.infer<typeof TodaySchema>;

/** PUT /v1/dry-days/{date}'s answer: the answer as kept, and the server's time of it. */
export const DryDayAnswerSchema = z.object({
  date: DaySchema,
  answer: DryAnswerSchema,
  answeredAt: StampSchema,
});
export type DryDayAnswer = z.infer<typeof DryDayAnswerSchema>;

export const CHECK_IN_TYPES = CHECK_IN_TYPE_NAMES;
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
