// User-facing copy for the moves library (PRD-006): every move in Fourteen's own copy of wger, to
// browse and search, by muscle and by kit. Plain UK English. The moves are wger's, not a coach's, so
// nothing here carries an AI caption; each picture and its words carry their credit
// (src/moves/strings.ts). Nothing here talks of calories, weight or bodies (R9).

export const LIBRARY_COPY = Object.freeze({
  title: 'Moves',
  /** On Workouts, the way in. */
  open: 'Browse the moves',
  openHint: 'Every move, with how to do it. Search, or pick a muscle or kit.',
  lead: 'Every move in the library, from wger. Open one to see how it’s done.',
  search: 'Search moves',
  searchHelper: 'Like “squat” or “row”.',
  muscle: 'Muscle',
  kit: 'Kit',
  any: 'Any',
  loading: 'Loading the moves…',
  loadingMore: 'Loading more…',
  more: 'Show more',
  moreFailed: 'The next moves didn’t load.',
  tryAgain: 'Try again',
  none: 'No moves match',
  noneHint: 'Try other words, or fewer filters.',
  notReady: 'The moves library isn’t ready yet',
  notReadyHint: 'It fills from Fourteen’s copy of wger. Have another look later.',
  hasPicture: 'Picture',
  summary: (parts: readonly string[]) => parts.join(' · '),
  /** Under the list: whose the moves are. */
  credit:
    'Moves, pictures and steps from wger.de, each under its own open licence. Open a move to see who made it.',
  /** One move's page. */
  moveLoading: 'Loading the move…',
  moveGone: 'This move isn’t in the library',
  moveGoneHint: 'It may have been taken out. Go back to the moves.',
  works: 'Works',
  also: 'Also works',
  needs: 'Kit',
  noKit: 'None listed',
  /** On a workout's page, the name of a move the library has. */
  openMove: (move: string) => `Open ${move} in the moves library`,
  openMoveHint: 'Shows its picture and how to do it.',
});
