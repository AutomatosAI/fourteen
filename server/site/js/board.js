// The stadium board: a canvas of dots that light, glow, answer a finger and go dark. It draws only
// while something is changing, and holds still for a person who asked for less motion.

const lessMotion = matchMedia('(prefers-reduced-motion: reduce)');
/** Read it where it is used: it follows the person's setting while the page is open. */
export let reduceMotion = lessMotion.matches;
lessMotion.addEventListener('change', ({ matches }) => {
  reduceMotion = matches;
});

const COLOURS = ['dry', 'ses', 'crown', 'ink', 'unlit'];
const LIT_RADIUS = 0.4;
const UNLIT_RADIUS = 0.3;
const FIELD_RADIUS = 0.085;
const REACH = 3.4; // how far a pointer's light reaches, in dots
const RING_SPEED = 0.022; // dots a millisecond
const RING_WIDTH = 2.2;
const RING_REACH = 46;
const EASE = 0.2;
const STILL = 0.004;
const GLOW = 0.26;

function readColours() {
  const style = getComputedStyle(document.documentElement);
  return Object.fromEntries(COLOURS.map((name) => [name, style.getPropertyValue(`--${name}`).trim()]));
}

const isNight = () => document.documentElement.dataset.light === 'night';

/** One soft disc of light a colour, drawn once and stamped under each lit dot. */
function glowOf(colour) {
  const size = 64;
  const stamp = document.createElement('canvas');
  stamp.width = size;
  stamp.height = size;
  const ctx = stamp.getContext('2d');
  const fade = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  fade.addColorStop(0, '#000f');
  fade.addColorStop(1, '#0000');
  ctx.fillStyle = fade;
  ctx.fillRect(0, 0, size, size);
  // The fade is a mask over the flat colour, so the light thins out without going grey.
  ctx.globalCompositeOperation = 'source-in';
  ctx.fillStyle = colour;
  ctx.fillRect(0, 0, size, size);
  return stamp;
}

function cellsOf({ cols, rows, isBoard }) {
  return Array.from({ length: cols * rows }, (_, i) => {
    const col = i % cols;
    const row = Math.floor(i / cols);
    return { col, row, board: isBoard(col, row), level: 0, target: 0, colour: 'unlit' };
  });
}

const ringHeat = (rings, now, col, row) =>
  rings.reduce((most, ring) => {
    const edge = (now - ring.at) * RING_SPEED;
    const off = Math.abs(Math.hypot(col - ring.col, row - ring.row) - edge);
    return Math.max(most, Math.max(0, 1 - off / RING_WIDTH) * Math.max(0, 1 - edge / RING_REACH));
  }, 0);

const pointerHeat = (pointer, col, row) =>
  pointer === null ? 0 : Math.max(0, 1 - Math.hypot(col + 0.5 - pointer.col, row + 0.5 - pointer.row) / REACH);

function eased({ level, target }) {
  const gap = target - level;
  return reduceMotion || Math.abs(gap) < STILL ? target : level + gap * EASE;
}

class Board {
  constructor(canvas, { layout, paint }) {
    Object.assign(this, { canvas, layout, paint, ctx: canvas.getContext('2d') });
    Object.assign(this, { grid: null, cells: [], colours: {}, glows: {}, rings: [], pointer: null, frame: 0 });
  }

  wake() {
    if (this.frame === 0) this.frame = requestAnimationFrame((now) => this.draw(now));
  }

  centre({ col, row }) {
    const { pitch, x, y } = this.grid;
    return { pitch, cx: x + (col + 0.5) * pitch, cy: y + (row + 0.5) * pitch };
  }

  disc(cx, cy, radius, colour) {
    this.ctx.fillStyle = this.colours[colour];
    this.ctx.beginPath();
    this.ctx.arc(cx, cy, radius, 0, Math.PI * 2);
    this.ctx.fill();
  }

  glow(cell, heat) {
    if (cell.level <= STILL) return;
    const { pitch, cx, cy } = this.centre(cell);
    const reach = pitch * (1.1 + heat * 0.5);
    this.ctx.globalAlpha = GLOW * cell.level;
    this.ctx.drawImage(this.glows[cell.colour], cx - reach, cy - reach, reach * 2, reach * 2);
    this.ctx.globalAlpha = 1;
  }

  dot(cell, heat) {
    const { pitch, cx, cy } = this.centre(cell);
    this.disc(cx, cy, pitch * (cell.board ? UNLIT_RADIUS + heat * 0.08 : FIELD_RADIUS + heat * 0.2), 'unlit');
    if (cell.level <= STILL) return;
    this.ctx.globalAlpha = cell.level;
    this.disc(cx, cy, pitch * (LIT_RADIUS * (0.7 + 0.3 * cell.level) + heat * 0.06), cell.colour);
    this.ctx.globalAlpha = 1;
  }

  /** One frame: every level eased towards its target, every glow under every dot. */
  draw(now) {
    this.frame = 0;
    if (this.grid === null) return;
    this.rings = this.rings.filter((ring) => (now - ring.at) * RING_SPEED < RING_REACH);
    this.ctx.clearRect(0, 0, this.canvas.clientWidth, this.canvas.clientHeight);
    this.cells = this.cells.map((cell) => ({ ...cell, level: eased(cell) }));
    const heats = this.cells.map(({ col, row }) =>
      Math.max(ringHeat(this.rings, now, col, row), pointerHeat(this.pointer, col, row)),
    );
    if (isNight()) this.cells.forEach((cell, i) => this.glow(cell, heats[i])); // a board throws no light by day
    this.cells.forEach((cell, i) => this.dot(cell, heats[i]));
    if (this.rings.length > 0 || this.cells.some((cell) => cell.level !== cell.target)) this.wake();
  }

  /** Light what `paint` answers; what is lit now and not in it goes dark in its own colour. */
  light() {
    const wanted = new Map(this.paint().map(([col, row, colour]) => [`${col},${row}`, colour]));
    this.cells = this.cells.map((cell) => {
      const colour = wanted.get(`${cell.col},${cell.row}`);
      return { ...cell, target: colour === undefined ? 0 : 1, colour: colour ?? cell.colour };
    });
    this.wake();
  }

  recolour() {
    this.colours = readColours();
    this.glows = Object.fromEntries(COLOURS.map((name) => [name, glowOf(this.colours[name])]));
    this.wake();
  }

  resize() {
    const width = this.canvas.clientWidth;
    const height = this.canvas.clientHeight;
    if (width === 0 || height === 0) return;
    const ratio = Math.min(devicePixelRatio || 1, 2);
    this.canvas.width = Math.round(width * ratio);
    this.canvas.height = Math.round(height * ratio);
    this.ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    this.grid = this.layout(width, height);
    const before = new Map(this.cells.map((cell) => [`${cell.col},${cell.row}`, cell]));
    this.cells = cellsOf(this.grid).map((cell) => {
      const old = before.get(`${cell.col},${cell.row}`);
      return old === undefined ? cell : { ...cell, level: old.level, colour: old.colour };
    });
    this.light();
  }

  place(event) {
    const box = this.canvas.getBoundingClientRect();
    const { pitch, x, y } = this.grid;
    return { col: (event.clientX - box.left - x) / pitch, row: (event.clientY - box.top - y) / pitch };
  }

  /** A ring of light runs out from a dot. */
  ring(col, row) {
    if (reduceMotion || this.grid === null) return;
    this.rings = [...this.rings.slice(-3), { col, row, at: performance.now() }];
    this.wake();
  }

  /** The dots near a pointer swell, and a tap sends a ring: `target` is what is listened to. */
  answerTo(target) {
    const point = (pointer) => {
      this.pointer = pointer;
      this.wake();
    };
    target.addEventListener('pointermove', (event) => {
      if (!reduceMotion && this.grid !== null && event.pointerType !== 'touch') point(this.place(event));
    });
    target.addEventListener('pointerleave', () => point(null));
    target.addEventListener('pointerdown', (event) => {
      if (this.grid === null || event.target.closest('a, button, input')) return;
      const { col, row } = this.place(event);
      this.ring(col, row);
    });
  }
}

/**
 * A board on `canvas`. `layout(width, height)` answers { pitch, cols, rows, x, y, isBoard }: the
 * size of a dot's place, the grid, where it starts, and which places hold an unlit dot (the rest are
 * the faint field). `paint()` is asked for the lit dots each time the board is laid out again.
 */
export function createBoard(canvas, { layout, paint }) {
  const board = new Board(canvas, { layout, paint });
  board.recolour();
  new ResizeObserver(() => board.resize()).observe(canvas);
  document.addEventListener('look', () => board.recolour());
  return {
    repaint: () => board.light(),
    relayout: () => board.resize(),
    ring: (col, row) => board.ring(col, row),
    answerTo: (target) => board.answerTo(target),
  };
}

/** A board that holds just `cols` x `rows` dots, centred, every one a board dot unless `gap` says not. */
export const fitted = (cols, rows, gap = () => false) => (width, height) => {
  const pitch = Math.min(width / cols, height / rows);
  return {
    pitch,
    cols,
    rows,
    x: (width - cols * pitch) / 2,
    y: (height - rows * pitch) / 2,
    isBoard: (col, row) => !gap(col, row),
  };
};
