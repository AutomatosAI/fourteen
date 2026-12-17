// One made-up group's six weeks, and the tables read from them.
const SCORES = { Tom: [11, 10, 12, 9, 13, 12], Maya: [9, 11, 10, 12, 11, 13], Priya: [7, 9, 11, 12, 10, 11], Sam: [5, 8, 7, 10, 9, 9], Leo: [4, 6, 9, 8, 10, 7] };
/** Week 6 in parts: dry days, days trained, points for the target. */
export const WEEK_SIX = { Tom: [7, 3, 2], Maya: [6, 5, 2], Priya: [5, 4, 2], Sam: [4, 3, 2], Leo: [5, 2, 0] };

export const LAST = 5;
export const PEOPLE = Object.entries(SCORES).map(([name, weeks]) => ({
  name,
  weeks,
  totals: weeks.map((_, week) => weeks.slice(0, week + 1).reduce((sum, score) => sum + score, 0)),
}));

/** Who took a week's crown: everyone on its top score. */
export function winnersOf(week) {
  const top = Math.max(...PEOPLE.map((person) => person.weeks[week]));
  return PEOPLE.filter((person) => person.weeks[week] === top).map((person) => person.name);
}

/** The table for a week, or the season up to it, best first. */
export function tableOf({ mode, picked }) {
  const winners = winnersOf(picked);
  return PEOPLE.map(({ name, weeks, totals }) => ({
    name,
    value: mode === 'week' ? weeks[picked] : totals[picked],
    crown: mode === 'week' && winners.includes(name),
    shared: winners.length > 1,
    parts: WEEK_SIX[name],
  })).sort((a, b) => b.value - a.value);
}
