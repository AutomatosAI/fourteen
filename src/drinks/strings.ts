// User-facing copy for drinks not had and money kept (PRD-002 US-208). "About", because it is
// worked out from a usual week. The usual week is never sent, and the words say so; the money kept goes
// only when the person adds it to the group's goal (src/goal).

import { deviceWord } from '../layout/device';
import { onlyOnAPad } from '../layout/here';

export const DRINKS_COPY = Object.freeze({
  row: 'Drinks not had',
  rowOff: 'Off. Say what a usual week was to see it on Me.',
  rowOn: (perWeek: number) => `A usual week: ${perWeek} ${perWeek === 1 ? 'drink' : 'drinks'}`,
  set: 'Set it up',
  change: 'Change',
  clear: 'Clear it',
  cleared: 'Cleared.',
  saved: `Saved on this ${deviceWord()}${onlyOnAPad()}.`,
  title: 'A usual week',
  lead: `What did a usual week look like before? Me then shows what your dry days kept. Kept on this ${deviceWord()} only, never sent.`,
  perWeek: 'Drinks a week',
  perWeekHelper: 'A whole number from 1 to 100.',
  perWeekProblem: 'Type a whole number from 1 to 100.',
  cost: 'What one costs',
  costHelper: 'For example 5.50',
  costProblem: 'Type what one costs, like 5.50.',
  currency: 'Money',
  save: 'Save',
  /** Me's tile (C-15): the drinks line, then the money line. */
  notHad: (count: number) => `About ${count} ${count === 1 ? 'drink' : 'drinks'} not had.`,
  kept: (money: string) => `About ${money} kept.`,
  /** While the figure is under one drink: no "About 0". */
  noneYet: 'Nothing to count yet. Each dry day adds to it.',
  tileLabel: 'Over your dry days',
  /** Each half of the tile, when different people see them. */
  drinks: 'Drinks',
  money: 'Money kept',
});

/** The money as Me says it: the sign, then the whole amount ("€54"). */
export function moneyWords(sign: string, amount: number): string {
  return sign + String(amount);
}
