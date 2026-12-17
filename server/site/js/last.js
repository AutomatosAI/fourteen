// The last call: the visitor's group on the board, in dots, and the page sent on to their mates.
// What is typed is drawn here and goes nowhere: no request, no store, not in the shared address.
import { createBoard, fitted } from './board.js';
import { canDraw, CROWN_CELLS, GLYPH_ROWS, textCells, textCols } from './dots.js';

const FIRST_NAME = 'SATURDAY CLUB';
const SMALL = 600;
const SMALL_COLS = 49; // eight letters and a dot either side
const CROWN_COLS = 9;
const LINE_STEP = GLYPH_ROWS + 1;
const NAME_FROM = LINE_STEP + 1; // under the crown and the board's edge

/** What the board can show of a name: accents dropped, other characters left out, never over `most`. */
const drawable = (name, most) =>
  [...name.normalize('NFD').replace(/\p{M}/gu, '').replace(/[’‘]/g, "'").toUpperCase()]
    .filter(canDraw)
    .join('')
    .replace(/ +/g, ' ')
    .trim()
    .slice(0, most); // ß is drawn as SS, so a name can grow

/** A name on one line, or on two where a small screen's dots would be too fine: at its space if it can. */
function linesOf(name, width) {
  if (width >= SMALL || textCols(name) <= SMALL_COLS - 2) return [name];
  const middle = name.length / 2;
  const spaces = [...name].flatMap((char, at) => (char === ' ' ? [at] : []));
  const nearest = spaces.sort((a, b) => Math.abs(a - middle) - Math.abs(b - middle))[0];
  const cut = nearest ?? Math.ceil(middle);
  return [name.slice(0, cut).trim(), name.slice(cut).trim()];
}

function cellsFor(lines, cols) {
  const crownLeft = Math.floor((cols - CROWN_COLS) / 2);
  const named = lines.flatMap((line, index) => {
    const left = Math.floor((cols - textCols(line)) / 2);
    return textCells(line).map(([col, row]) => [col + left, row + NAME_FROM + index * LINE_STEP, 'ink']);
  });
  return [...CROWN_CELLS.map(([col, row]) => [col + crownLeft, row + 1, 'crown']), ...named];
}

async function send(said) {
  const page = { title: 'Fourteen', text: 'Get fit with your mates. Who’s in?', url: location.origin + location.pathname };
  try {
    if (navigator.share) return await navigator.share(page);
    await navigator.clipboard.writeText(page.url);
    said.textContent = 'Link copied. Over to the group chat.';
  } catch (error) {
    if (error.name !== 'AbortError') said.textContent = `Copy this: ${page.url}`;
  }
}

export function startLast() {
  const canvas = document.getElementById('lastboard');
  const input = document.getElementById('groupname');
  const wideCols = textCols('M'.repeat(input.maxLength)) + 2;
  let name = FIRST_NAME;
  let lines = [name];
  let cols = wideCols;
  const board = createBoard(canvas, {
    layout: (width, height) => {
      lines = linesOf(name, width);
      cols = width < SMALL ? Math.max(SMALL_COLS, ...lines.map((line) => textCols(line) + 2)) : wideCols;
      return fitted(cols, NAME_FROM + lines.length * LINE_STEP)(width, height);
    },
    paint: () => cellsFor(lines, cols),
  });
  const say = () => canvas.setAttribute('aria-label', `The dot board, with the crown lit over ${name}`);
  input.addEventListener('input', () => {
    name = drawable(input.value, input.maxLength) || FIRST_NAME;
    say();
    board.relayout();
  });
  input.addEventListener('change', () => board.ring(cols / 2, GLYPH_ROWS / 2));
  board.answerTo(canvas);
  document.getElementById('share').addEventListener('click', () => send(document.getElementById('shared')));
  say();
}
