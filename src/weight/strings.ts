// User-facing copy for weight (C-15 Me's weight tile, the typed weight), word for word as the
// frames have them where they have them. Kilos never leave the phone; the percent can, only from
// Share as percent (US-303, whose words and the Weight row's are src/weight-share/strings.ts).

import { deviceWord } from '../layout/device';
import { onlyOnAPad } from '../layout/here';

export const WEIGHT_COPY = Object.freeze({
  title: 'Weight',
  since: (day: string) => `Weight since ${day}`,
  noStart: 'Add your starting weight',
  noStartDetail: 'Your weight on the season’s first day, or the nearest you have.',
  noLatest: 'Add today’s weight',
  update: 'Update today’s weight',
  sheetStartTitle: 'Your starting weight',
  sheetLatestTitle: 'Today’s weight',
  field: 'Kilograms',
  fieldHelper: `Kept on this ${deviceWord()} only. Nobody else sees it.`,
  save: 'Save',
  problems: {
    empty: 'Type your weight in kilograms.',
    notANumber: 'Type a number, like 82.4.',
    outOfRange: 'Type a weight between 30 and 300 kilograms.',
  },
  saved: `Kept on this ${deviceWord()}${onlyOnAPad()}.`,
});
