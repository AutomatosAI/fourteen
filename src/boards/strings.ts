// User-facing copy for Boards (C-12) and the season's end (C-20), word for word as the frames have
// them where a frame draws the words. The crown always has a word beside its mark (US-110). The
// season's end names who owes the forfeit; the app handles no money (6.4).

import { APP_NAME } from '../brand/strings';
import { deviceWord } from '../layout/device';

const count = (value: number, one: string, other: string) =>
  `${value} ${value === 1 ? one : other}`;

export const BOARDS_COPY = Object.freeze({
  period: 'Board',
  week: 'Week',
  season: 'Season',
  measure: 'Measure',
  score: 'Score',
  sessions: 'Sessions',
  dryDays: 'Dry days',
  /** The line over a board: "Week 3 · out of 14", "Week 3 · sessions", "January so far · 3 weeks". */
  weekOutOf: (week: number, outOf: number) => `Week ${week} · out of ${outOf}`,
  weekMeasure: (week: number, measure: string) => `Week ${week} · ${measure.toLowerCase()}`,
  monthSoFar: (month: string, weeks: number) =>
    `${month} so far · ${count(weeks, 'week', 'weeks')}`,
  seasonSoFar: (weeks: number) => `The season so far · ${count(weeks, 'week', 'weeks')}`,
  holdsCrown: 'Holds the crown',
  keptCrown: 'Kept the crown',
  heldLastWeek: 'Held it last week',
  sharesCrown: 'Shares the crown',
  you: 'You',
  mostImproved: 'Most improved',
  up: (up: number) => `Up ${up}`,
  /** A person's crowns, never added together: "2 crowns", "1 crown, shared", "2 crowns, 1 shared". */
  crownsWon: (won: number) => count(won, 'crown', 'crowns'),
  crownsShared: (shared: number) => `${count(shared, 'crown', 'crowns')}, shared`,
  crownsBoth: (won: number, shared: number) => `${count(won, 'crown', 'crowns')}, ${shared} shared`,
  /** What a row says to VoiceOver and TalkBack: "Rank 3, Tom, You, 11". */
  rowLabel: (rank: number, name: string, value: number | string, notes: readonly string[]) =>
    [`Rank ${rank}`, name, ...notes, String(value)].join(', '),
  pinned: 'Pinned: your row',
  beforeSeason: (date: string) => `The boards start on ${date}.`,
  empty: 'Nothing on this board yet.',
  notDoingDry: 'You’re not doing dry days, so you’re not on this board.',
  notOnBoard: 'You’re not on this board yet.',
  /** A person who does not share a board's figure (What the group sees), under the ranked rows. */
  notSharing: 'Not sharing',
  youNotSharing:
    'You’re not sharing this, so you’re not on this board. Change it in What the group sees.',
  outOfDate: `The boards as this ${deviceWord()} last had them. They update when you’re back online.`,
  /** The weight board (US-303): only those who share a percent, the figure that counts. */
  weight: 'Weight',
  weightLine: 'Change since the season began',
  weightNote: 'Only people who share it are here. At most 1% a week counts, and nothing past 5%.',
  /** The steps and distance boards: only those who share them with the group, never a score. */
  steps: 'Steps',
  distance: 'Distance',
  stepsLine: 'Steps this week',
  distanceLine: 'Km in sessions this week',
  activityNote:
    'Only people who share it are here. It never counts towards the score or the crown.',
  km: (km: string) => `${km} km`,
});

/** The charts over the boards: the season race, the week's split and the group's target. */
export const CHART_WORDS = Object.freeze({
  raceTitle: 'The season race',
  raceWeek: 'Week score',
  raceTotal: 'Season total',
  raceMode: 'Race by week score or by season total',
  raceEmpty: 'The race draws here once the season’s first week begins.',
  raceAlone: 'Just you so far. Your friends’ lines show here once they join and share.',
  raceNoCrown: 'No crown yet',
  /** "The season race by week score: 3 weeks. You: 3, 14, 0. Bob: 9, 12, 4." */
  raceSummary: (mode: string, weeks: number, lines: readonly string[]) =>
    [
      `The season race by ${mode.toLowerCase()}: ${weeks} ${weeks === 1 ? 'week' : 'weeks'}`,
      ...lines,
    ].join('. '),
  raceLine: (name: string, values: readonly string[]) => `${name}: ${values.join(', ')}`,
  /** "Week 2: You 14, Bob 9. Crown: You." */
  racePicked: (week: number, figures: readonly string[], crown: string | null) =>
    `Week ${week}: ${figures.join(', ')}.${crown === null ? '' : ` Crown: ${crown}.`}`,
  noFigure: 'no figure',
  splitTitle: (week: number) => `Week ${week}, split`,
  splitDry: 'Dry days',
  splitCheckIns: 'Check-ins',
  splitTarget: 'Target met',
  splitEmpty: 'Each person’s week shows here, split into its parts, once there are days in it.',
  /** "Bob: 11 of 14. Dry days 5, check-ins 4, target 2." */
  splitRow: (
    name: string,
    score: number,
    outOf: number,
    dry: number,
    checkIns: number,
    target: number,
  ) => `${name}: ${score} of ${outOf}. Dry days ${dry}, check-ins ${checkIns}, target ${target}.`,
  splitFigures: (score: number, outOf: number) => `${score}/${outOf}`,
  /** "Dry 7 · Check-ins 4 · Target 2": each part named beside its figure, never by colour alone. */
  splitParts: (dry: number, checkIns: number, target: number) =>
    `Dry ${dry} · Check-ins ${checkIns} · Target ${target}`,
  raceFigures: 'Tap or drag along the chart to see a week.',
  targetTitle: 'The group’s target',
  weeksLabel: (week: number) => `Week ${week}`,
});

export const SEASON_END_COPY = Object.freeze({
  endsOn: (date: string) => `Season ends ${date}`,
  doneMonth: (month: string) => `${month}’s done`,
  doneSeason: 'The season’s done',
  finalTableMonth: (month: string) => `Final table, ${month}.`,
  finalTable: 'Final table.',
  crownsInMonth: (month: string) => `Crowns in ${month}`,
  crowns: 'Crowns this season',
  /** "Week 5: Bob and Tom, 13 each"; "Week 4: Bob, 13". */
  crownLine: (week: number, names: string, score: number, shared: boolean) =>
    `Week ${week}: ${names}, ${score}${shared ? ' each' : ''}`,
  you: 'You',
  youAfter: 'you',
  owes: (names: string) => `${names} owes the forfeit.`,
  owe: (names: string) => `${names} owe the forfeit.`,
  lastPlace: (names: string) => `Last place: ${names}.`,
  agreed: `The forfeit you all agreed. ${APP_NAME} only keeps the table.`,
  sessions: 'Sessions',
  dryDays: 'Dry days',
  met: 'Target met',
  notMet: 'Target not met',
});
