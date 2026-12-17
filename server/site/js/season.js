// The season race: five friends over six weeks, run when it comes on screen, then read by finger,
// mouse or the week buttons. The people and the scores are made up, and the page says so.
import { reduceMotion } from './board.js';
import { crownGroup, crownSvg } from './dots.js';
import { LAST, PEOPLE, tableOf, winnersOf } from './season-data.js';

const STEP_MS = 520;
const LABEL_GAP = 24;
const NARROW = 520;
const CROWN = 18;
const LINE_CLASS = { Tom: 'lead-a', Maya: 'lead-b' };

const spotOf = (width, height, mode) => {
  const box = { left: 30, right: width < NARROW ? 84 : 112, top: 42, bottom: 34 };
  const most = mode === 'week' ? 14 : 70;
  return {
    most,
    x: (week) => box.left + (week * (width - box.left - box.right)) / LAST,
    y: (value) => box.top + (height - box.top - box.bottom) * (1 - value / most),
    end: width - box.right + 12,
    floor: height - box.bottom,
  };
};

const scoresOf = (person, mode) => (mode === 'week' ? person.weeks : person.totals);

/** A person's value part-way between two weeks. */
function valueAt(scores, at) {
  const week = Math.min(LAST, Math.floor(at));
  const next = scores[Math.min(LAST, week + 1)];
  return scores[week] + (next - scores[week]) * (at - week);
}

function gridHtml(spot, { picked }) {
  const lines = [0, spot.most / 2, spot.most].map(
    (value) => `<line class="grid" x1="30" x2="${spot.end}" y1="${spot.y(value)}" y2="${spot.y(value)}"/><text x="22" y="${spot.y(value) + 4}" text-anchor="end">${value}</text>`,
  );
  return `${lines.join('')}<line class="now" x1="${spot.x(picked)}" x2="${spot.x(picked)}" y1="14" y2="${spot.floor}"/>`;
}

function lineHtml(person, spot, { mode, at }) {
  const scores = scoresOf(person, mode);
  const whole = scores.slice(0, Math.floor(at) + 1).map((value, week) => `${spot.x(week)},${spot.y(value)}`);
  const tip = `${spot.x(at)},${spot.y(valueAt(scores, at))}`;
  return `<polyline class="${LINE_CLASS[person.name] ?? ''}" points="${[...whole, tip].join(' ')}"/>`;
}

/** The faces at the lines' tips, moved apart so no two names sit on each other. */
function headsHtml(spot, { mode, at }) {
  const heads = PEOPLE.map((person, index) => ({ person, index, value: valueAt(scoresOf(person, mode), at) })).sort((a, b) => b.value - a.value || a.index - b.index);
  const placed = heads.reduce((done, head) => {
    const above = done.at(-1);
    const y = spot.y(head.value);
    return [...done, { ...head, y: above === undefined ? y : Math.max(y, above.y + LABEL_GAP) }];
  }, []);
  const over = Math.max(0, (placed.at(-1)?.y ?? 0) - spot.floor);
  return placed
    .map(({ person, index, value, y }) => {
      const place = y - over;
      return `<circle class="head h${index + 1}" cx="${spot.x(at)}" cy="${place}" r="13"/><text class="init" x="${spot.x(at)}" y="${place + 4}">${person.name[0]}</text>
        <text class="name" x="${spot.x(at) + 19}" y="${place + 5}">${person.name} <tspan class="score">${Math.round(value)}</tspan></text>`;
    })
    .join('');
}

function crownsHtml(spot, { at }) {
  return Array.from({ length: Math.floor(at) + 1 }, (_, week) => {
    const names = winnersOf(week);
    const y = spot.y(Math.max(...PEOPLE.map((person) => person.weeks[week]))) - (week === LAST ? 34 : 26);
    return names.map((_name, k) => crownGroup(spot.x(week) - CROWN / 2 + (k - (names.length - 1) / 2) * CROWN, y, CROWN)).join('');
  }).join('');
}

function draw(chart, view) {
  const width = chart.clientWidth;
  if (width === 0) return;
  const spot = spotOf(width, chart.clientHeight, view.mode);
  chart.innerHTML = [gridHtml(spot, view), ...[...PEOPLE].reverse().map((person) => lineHtml(person, spot, view)), headsHtml(spot, view), view.mode === 'week' ? crownsHtml(spot, view) : ''].join('');
}

function rowHtml(row, { full }) {
  const mark = row.crown ? `${crownSvg(18)}<span class="sr">${row.shared ? 'shares the crown' : 'takes the crown'}</span>` : '';
  const parts = full ? row.parts.map((part) => `<td>${part}</td>`).join('') : '';
  return `<tr><td><span class="who">${row.name}${mark}</span></td>${parts}<td class="sc">${row.value}</td></tr>`;
}

function noteFor({ mode, picked }) {
  if (mode === 'season') return picked === LAST ? 'Tom by one. Leo’s looking at the cookbook.' : '';
  if (winnersOf(picked).length > 1) return `A tie: ${winnersOf(picked).join(' and ')} share the crown.`;
  return picked === LAST ? 'Dry days, days trained, and 2 for meeting a target of 3 sessions.' : `${winnersOf(picked)[0]} took the crown.`;
}

function showTable(view) {
  const { mode, picked } = view;
  const full = mode === 'week' && picked === LAST;
  const heads = ['Name', ...(full ? ['Dry', 'Trained', 'Target'] : []), mode === 'week' ? 'Score' : 'Total'];
  document.getElementById('tabh').textContent = mode === 'week' ? `Week ${picked + 1}` : `The season, ${picked + 1} ${picked === 0 ? 'week' : 'weeks'} in`;
  document.getElementById('tabsub').textContent = mode === 'week' ? 'Out of 14' : 'Weekly scores added up';
  document.getElementById('tab').innerHTML =
    `<thead><tr>${heads.map((head) => `<th scope="col">${head}</th>`).join('')}</tr></thead><tbody>${tableOf(view).map((row) => rowHtml(row, { full })).join('')}</tbody>`;
  document.getElementById('tabnote').textContent = noteFor(view);
  document.querySelectorAll('#weekbtns button').forEach((button, week) => button.setAttribute('aria-pressed', week === picked));
  document.querySelectorAll('[data-mode]').forEach((button) => button.setAttribute('aria-pressed', button.dataset.mode === mode));
}

export function startSeason() {
  const chart = document.getElementById('racechart');
  let view = { mode: 'week', picked: LAST, at: reduceMotion ? LAST : 0 };
  let frame = 0;
  let stopWaiting = () => {};
  const show = (change) => {
    view = { ...view, ...change };
    draw(chart, view);
    showTable(view);
  };
  /** A person's own choice: the race stops where it ends, and the table is read out. */
  const choose = (change) => {
    stopWaiting();
    cancelAnimationFrame(frame);
    show({ at: LAST, ...change });
    document.getElementById('racesaid').textContent = `${document.getElementById('tabh').textContent}. ${tableOf(view).map((row) => `${row.name} ${row.value}`).join(', ')}.`;
  };
  const run = () => {
    cancelAnimationFrame(frame);
    if (reduceMotion) return;
    const began = performance.now();
    const step = (now) => {
      const at = Math.min(LAST, Math.max(0, now - began) / STEP_MS);
      show({ at, picked: Math.floor(at) });
      if (at < LAST) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
  };
  listen(chart, { choose, run, viewNow: () => view });
  new ResizeObserver(() => draw(chart, view)).observe(chart);
  show({});
  if (!reduceMotion) stopWaiting = runWhenSeen(chart, run);
}

function listen(chart, { choose, run, viewNow }) {
  const weeks = document.getElementById('weekbtns');
  weeks.innerHTML = Array.from({ length: LAST + 1 }, (_, week) => `<button type="button" aria-label="Week ${week + 1}">W${week + 1}</button>`).join('');
  [...weeks.children].forEach((button, week) => button.addEventListener('click', () => choose({ picked: week })));
  document.querySelectorAll('[data-mode]').forEach((button) => button.addEventListener('click', () => choose({ mode: button.dataset.mode })));
  document.getElementById('racereplay').addEventListener('click', run);
  const point = (event) => {
    if (viewNow().at < LAST) return;
    const spot = spotOf(chart.clientWidth, chart.clientHeight, viewNow().mode);
    const along = (event.clientX - chart.getBoundingClientRect().left - spot.x(0)) / (spot.x(1) - spot.x(0));
    const picked = Math.max(0, Math.min(LAST, Math.round(along)));
    if (picked !== viewNow().picked) choose({ picked });
  };
  chart.addEventListener('pointermove', point);
  chart.addEventListener('pointerdown', point);
}

/** Runs once, when the chart comes on screen; answers what calls that off. */
function runWhenSeen(chart, run) {
  const watch = new IntersectionObserver(
    (entries) => {
      if (!entries.some((entry) => entry.isIntersecting)) return;
      watch.disconnect();
      run();
    },
    { threshold: 0.4 },
  );
  watch.observe(chart);
  return () => watch.disconnect();
}
