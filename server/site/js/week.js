// How the 14 works: tap the days and the board counts. The rules are the app's
// (server/src/scoring/person.ts); server/src/__tests__/site-week.test.ts holds the two together.
import { createBoard, fitted, reduceMotion } from './board.js';
import { CROWN_CELLS, textCells } from './dots.js';
import { scoreOf, SESSION_MOST, TARGET_SESSIONS } from './score.js';

const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const PERFECT = 14;
const DIGITS_FROM = 11; // the crown is nine wide, then a gap of two
const STEP_MS = 60;
const none = DAYS.map(() => false);
const all = DAYS.map(() => true);
const on = (...days) => DAYS.map((_, index) => days.includes(index));

const WEEKS = {
  first: { dry: on(0, 1, 2, 3, 4), trained: on(0, 2, 4) },
  clear: { dry: none, trained: none },
  decent: { dry: on(0, 1, 2, 3, 4, 6), trained: on(0, 2, 5) },
  perfect: { dry: all, trained: on(0, 1, 3, 4, 5) },
};

const cellsFor = (score) => [
  ...(score === PERFECT ? CROWN_CELLS.map(([col, row]) => [col, row, 'crown']) : []),
  ...textCells(String(score).padStart(2, ' ')).map(([col, row]) => [col + DIGITS_FROM, row, score === PERFECT ? 'ink' : 'ses']),
];

function noteFor({ total, days }) {
  if (total === PERFECT) return 'A perfect week. Good luck to the rest of them.';
  if (days > SESSION_MOST) return `${days} days trained, and only ${SESSION_MOST} count. Have a rest.`;
  const short = TARGET_SESSIONS - days;
  if (short > 0) return `${short} more ${short === 1 ? 'session' : 'sessions'} and the target’s 2 points are yours.`;
  return total >= 12 ? 'That’s crown territory.' : 'Target met.';
}

const dayHtml = (day, index) =>
  `<div class="day-col"><span>${day}</span>
    <button type="button" class="tog dry" data-kind="dry" data-day="${index}" aria-label="${day}, dry day"><i></i>Dry</button>
    <button type="button" class="tog" data-kind="trained" data-day="${index}" aria-label="${day}, trained"><i></i>Train</button></div>`;

export function startWeek() {
  const days = document.getElementById('days');
  const canvas = document.getElementById('weekboard');
  days.innerHTML = DAYS.map(dayHtml).join('');
  let week = WEEKS.first;
  let shown = scoreOf(week).total;
  let timer = 0;
  const board = createBoard(canvas, { layout: fitted(22, 7, (col) => col === 9 || col === 10 || col === 16), paint: () => cellsFor(shown) });

  const countTo = (total) => {
    clearTimeout(timer);
    if (shown === total) return;
    shown = reduceMotion ? total : shown + Math.sign(total - shown);
    board.repaint();
    if (shown === PERFECT) board.ring(4, 3);
    timer = setTimeout(() => countTo(total), STEP_MS);
  };
  const show = () => {
    const score = scoreOf(week);
    days.querySelectorAll('.tog').forEach((button) => button.setAttribute('aria-pressed', week[button.dataset.kind][Number(button.dataset.day)]));
    document.getElementById('weeksum').innerHTML =
      `Dry <b>${score.dry}</b> + trained <b>${score.trained}</b> + target <b>${score.target}</b> = <b>${score.total}</b>`;
    document.getElementById('weeknote').textContent = noteFor(score);
    canvas.setAttribute('aria-label', `The score: ${score.total} out of ${PERFECT}`);
    countTo(score.total);
  };

  days.addEventListener('click', (event) => {
    const button = event.target.closest('.tog');
    if (button === null) return;
    const { kind, day } = button.dataset;
    week = { ...week, [kind]: week[kind].map((value, index) => (index === Number(day) ? !value : value)) };
    show();
  });
  document.querySelectorAll('[data-week]').forEach((button) =>
    button.addEventListener('click', () => {
      week = WEEKS[button.dataset.week];
      show();
    }),
  );
  show();
}
