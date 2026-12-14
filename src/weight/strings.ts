// User-facing copy for weight (C-07 Your targets' Weight row, C-15 Me's weight tile), word for word
// as the frames have them where they have them. "Share as percent" is not offered (US-109: not
// until the weight board exists).

export const WEIGHT_COPY = Object.freeze({
  title: 'Weight',
  detail: 'Your weight never leaves this phone.',
  off: 'Off',
  onlyMe: 'Only me',
  choiceLabel: 'Weight: off or only me',
  since: (day: string) => `Weight since ${day}`,
  noStart: 'Add your starting weight',
  noStartDetail: 'Your weight on the season’s first day, or the nearest you have.',
  noLatest: 'Add today’s weight',
  update: 'Update today’s weight',
  sheetStartTitle: 'Your starting weight',
  sheetLatestTitle: 'Today’s weight',
  field: 'Kilograms',
  fieldHelper: 'Kept on this phone only. Nobody else sees it.',
  save: 'Save',
  problems: {
    empty: 'Type your weight in kilograms.',
    notANumber: 'Type a number, like 82.4.',
    outOfRange: 'Type a weight between 30 and 300 kilograms.',
  },
  saved: 'Kept on this phone.',
});
