// The chat's stores, made together from one database, with PRD-002's (the book, the week's
// challenge, cheers and plans, and the drafts' receipts), which hang off the group's timeline too,
// PRD-004's week plans and big nights, and what else the coaches draft and a person keeps: Chef's dinners and Trainer's programmes.
// `bookLibrary` is PRD-007's: the recipes and workouts written once for everyone, no person's.

import { createBigNightStore, type BigNightStore } from '../big-nights/store.js';
import { createBookLibraryStore, type BookLibraryStore } from '../book/library-store.js';
import { createBookStore, type BookStore } from '../book/store.js';
import { createChallengeStore, type ChallengeStore } from '../challenges/store.js';
import { createCheerStore, type CheerStore } from '../cheers/store.js';
import { createDraftReceiptStore, type DraftReceiptStore } from '../drafts/receipts.js';
import { createDinnerStore, type DinnerStore } from '../dinners/store.js';
import type { Db } from '../people/db.js';
import { createPlanStore, type PlanStore } from '../plans/store.js';
import { createWeekPlanStore, type WeekPlanStore } from '../plans/week-store.js';
import { createProgrammeStore, type ProgrammeStore } from '../programmes/store.js';
import { createTogetherStore, type TogetherStore } from '../together/store.js';
import { createCoachStore, type CoachStore } from './coach-store.js';
import { createEventStore, type EventStore } from './events-store.js';
import { createPintStore, type PintStore } from './pint-store.js';
import { createRoomsOwedStore, type RoomsOwedStore } from './rooms-owed-store.js';
import { createRoomStore, type RoomStore } from './rooms-store.js';
import { createRoundUpStore, type RoundUpStore } from './round-up-store.js';

export type ChatStores = Readonly<{
  coaches: CoachStore;
  events: EventStore;
  pints: PintStore;
  rooms: RoomStore;
  owed: RoomsOwedStore;
  roundUps: RoundUpStore;
  book: BookStore;
  bookLibrary: BookLibraryStore;
  challenges: ChallengeStore;
  cheers: CheerStore;
  plans: PlanStore;
  weekPlans: WeekPlanStore;
  bigNights: BigNightStore;
  receipts: DraftReceiptStore;
  dinners: DinnerStore;
  programmes: ProgrammeStore;
  /** PRD-009's rooms to train in (together/store.ts); `rooms`, above, is the group's room in Automatos. */
  together: TogetherStore;
}>;

export function createChatStores(db: Db): ChatStores {
  return Object.freeze({
    coaches: createCoachStore(db),
    events: createEventStore(db),
    pints: createPintStore(db),
    rooms: createRoomStore(db),
    owed: createRoomsOwedStore(db),
    roundUps: createRoundUpStore(db),
    book: createBookStore(db),
    bookLibrary: createBookLibraryStore(db),
    challenges: createChallengeStore(db),
    cheers: createCheerStore(db),
    plans: createPlanStore(db),
    weekPlans: createWeekPlanStore(db),
    bigNights: createBigNightStore(db),
    receipts: createDraftReceiptStore(db),
    dinners: createDinnerStore(db),
    programmes: createProgrammeStore(db),
    together: createTogetherStore(db),
  });
}
