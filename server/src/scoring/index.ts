// The scoring: one pure module. Nothing in src/scoring/ reads a clock, a database or the network;
// the instant and the group's time zone come in as arguments (docs/api.md, "The season's days" and
// "The week score, the boards and the crown").

export { dayOf, localDateOf, localNowOf, mondayOf, type LocalNow } from './calendar.js';
export { boardsOf, type BoardsView } from './boards.js';
export { historyOf, type HistoryView } from './history.js';
export type { GroupInput, SeasonInput } from './group.js';
export { checkInForCoach, inputForCoach, peopleForCoach } from './health-connect.js';
export {
  CHECK_IN_ORIGIN,
  CHECK_IN_SOURCES,
  CHECK_IN_TYPES,
  joinedOnOf,
  onScoreBoard,
  sharesOf,
  latestTargets,
  targetsIn,
  type Answer,
  type CheckIn,
  type CheckInOrigin,
  type CheckInSource,
  type CheckInType,
  type DryAnswer,
  type PersonRecord,
  type Shares,
  type Targets,
  type TargetsFrom,
} from './person.js';
export { dayRefusalOf, openDaysOf, type DayRefusal, type DaySeasons } from './streak.js';
export { daysOf, todayOf, type DayView, type TodayView } from './today.js';
