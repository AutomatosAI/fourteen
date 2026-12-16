// The hero: the dot field counts a week up to 14, then the crown lights and a ring runs out from it.
import { createBoard, reduceMotion } from './board.js';
import { CROWN_CELLS, textCells } from './dots.js';

const PERFECT = 14;
const DRY_MOST = 7;
const BLOCK = { cols: 11, rows: 15 }; // the crown over two digits, one row between
const DIGITS_FROM = 8;
const WIDE = 900;
const FIRST_DOT_MS = 350;
const DOT_MS = 120;
const TARGET_MS = 300;

const colourOf = (score) => {
  if (score === PERFECT) return 'ink';
  return score > DRY_MOST ? 'ses' : 'dry';
};

/** The block's lit dots for a score, from its own top left. */
function blockCells(score) {
  if (score === 0) return [];
  const digits = textCells(String(score).padStart(2, ' ')).map(([col, row]) => [col, row + DIGITS_FROM, colourOf(score)]);
  return score === PERFECT ? [...CROWN_CELLS.map(([col, row]) => [col + 1, row, 'crown']), ...digits] : digits;
}

/** Where the phone's left edge falls on a wide screen: its place and width are css/sections.css's. */
const phoneEdge = (width) => width - Math.max(width * 0.05, 18) - Math.min(290, Math.max(236, width * 0.19)) - 22;

function layoutFor(width, height) {
  const wide = width >= WIDE;
  const pitch = wide ? Math.min(54, height / 19.5, width / 37.5) : Math.min(28, width / 14.5, height / 16.6);
  const cols = Math.ceil(width / pitch);
  const rows = Math.ceil(height / pitch);
  const left = wide ? Math.floor(phoneEdge(width) / pitch) - BLOCK.cols : Math.round((cols - BLOCK.cols) / 2);
  const top = Math.max(0, Math.round((rows - BLOCK.rows) / 2) - (wide ? 1 : 0));
  const inBlock = (col, row) => {
    const x = col - left;
    const y = row - top;
    return x >= 0 && x < BLOCK.cols && y >= 0 && y < BLOCK.rows && y !== DIGITS_FROM - 1;
  };
  return { pitch, cols, rows, x: (width - cols * pitch) / 2, y: (height - rows * pitch) / 2, isBoard: inBlock, left, top };
}

const PHONE_WEEK = { days: 'MTWTFSS', trained: [1, 0, 1, 0, 0, 1, 0] };

function drawPhoneWeek() {
  const days = [...PHONE_WEEK.days].map((day) => `<span>${day}</span>`).join('');
  const dry = '<i class="dry"></i>'.repeat(DRY_MOST);
  const trained = PHONE_WEEK.trained.map((done) => `<i class="${done ? '' : 'none'}"></i>`).join('');
  document.getElementById('phoneweek').innerHTML = `<span></span>${days}<span>Dry</span>${dry}<span>Train</span>${trained}`;
}

export function startHero() {
  drawPhoneWeek();
  const canvas = document.getElementById('heroboard');
  const pips = document.getElementById('pips');
  pips.innerHTML = '<i></i>'.repeat(PERFECT);
  let score = reduceMotion ? PERFECT : 0;
  let place = { left: 0, top: 0 };
  let timer = 0;

  const board = createBoard(canvas, {
    layout: (width, height) => {
      place = layoutFor(width, height);
      return place;
    },
    paint: () => blockCells(score).map(([col, row, colour]) => [col + place.left, row + place.top, colour]),
  });

  const show = (next) => {
    score = next;
    [...pips.children].forEach((pip, index) => pip.classList.toggle('lit', index < score));
    board.repaint();
    if (score === PERFECT) board.ring(place.left + BLOCK.cols / 2, place.top + 3);
  };
  const count = () => {
    show(score + 1);
    if (score < PERFECT) timer = setTimeout(count, score < PERFECT - 2 ? DOT_MS : TARGET_MS);
  };
  const play = () => {
    clearTimeout(timer);
    show(reduceMotion ? PERFECT : 0);
    if (!reduceMotion) timer = setTimeout(count, FIRST_DOT_MS);
  };

  board.answerTo(document.getElementById('top'));
  document.getElementById('replay').addEventListener('click', play);
  play();
}
