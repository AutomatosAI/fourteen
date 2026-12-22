// User-facing copy for the pictures of the moves (PRD-004 US-414): the credit each picture and each
// set of steps carries, as its licence asks, and the sheet a tap on it opens. Plain UK English.

export const MOVES_COPY = Object.freeze({
  /** The workout page's button beside a move, and once it is open. */
  show: (move: string) => `Show how to do ${move}`,
  hide: (move: string) => `Hide how to do ${move}`,
  pictureLabel: (move: string) => `Picture: ${move}`,
  pictureLoading: 'The picture is loading.',
  pictureGone: 'The picture isn’t here just now.',
  howTo: 'How to do it',
  step: (number: number) => `${number}.`,
  pictureCredit: (author: string, licence: string) => `Picture: ${author}, ${licence}`,
  stepsCredit: (author: string, licence: string) => `Steps: ${author}, ${licence}`,
  /** A library move's name and words, where it has no steps to carry their credit (PRD-006). */
  wordsCredit: (author: string, licence: string) => `Words: ${author}, ${licence}`,
  creditHint: 'Shows who made it and its licence.',
  pictureTitle: 'About this picture',
  stepsTitle: 'About these steps',
  wordsTitle: 'About these words',
  madeBy: 'Made by',
  licence: 'Licence',
  source: 'From',
  unchanged: 'Shown as it was made.',
  asText: 'Shown as plain text.',
  close: 'Close',
  /** Under a list of workouts, and under a workout's moves (PRD-009): where the pictures are from. */
  rowsFrom: 'Pictures are from wger. Open a workout and tap a move’s picture to see who made it.',
  movesFrom: 'Pictures are from wger. Tap one to see who made it, and its licence.',
});
