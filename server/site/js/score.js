// A whole week's score, as the app counts it: 1 a dry day, 1 a day trained up to five, and 2 for
// meeting the target.
export const SESSION_MOST = 5;
export const TARGET_SESSIONS = 3;
const TARGET_POINTS = 2;

const count = (days) => days.filter(Boolean).length;

export function scoreOf({ dry, trained }) {
  const days = count(trained);
  const points = { dry: count(dry), trained: Math.min(days, SESSION_MOST), target: days >= TARGET_SESSIONS ? TARGET_POINTS : 0 };
  return { ...points, days, total: points.dry + points.trained + points.target };
}
