// The dot board's alphabet: 5 x 7 dots a letter, each row one base-32 digit (bit 4 is the left dot).
const GLYPHS = {
  A: 'ehhvhhh', B: 'uhhuhhu', C: 'ehggghe', D: 'uhhhhhu', E: 'vgguggv', F: 'vgguggg',
  G: 'ehgnhhf', H: 'hhhvhhh', I: 'e44444e', J: '72222ic', K: 'hikokih', L: 'ggggggv', M: 'hrllhhh',
  N: 'hpljhhh', O: 'ehhhhhe', P: 'uhhuggg', Q: 'ehhhlid', R: 'uhhukih', S: 'fgge11u', T: 'v444444',
  U: 'hhhhhhe', V: 'hhhhha4', W: 'hhhllla', X: 'hha4ahh', Y: 'hha4444', Z: 'v1248gv',
  0: 'ehhhhhe', 1: '4c4444e', 2: 'eh1248v', 3: 'v2421he', 4: '26aiv22', 5: 'vgu11he', 6: '68guhhe',
  7: 'v124888', 8: 'ehhehhe', 9: 'ehhf12c', '&': 'cik8lid', '?': 'eh12404', '!': '4444004',
  "'": 'c480000', '-': '000v000', '.': '00000cc', ' ': '0000000',
};
const CROWN_ROWS = ['100010001', '110111011', '111111111', '111111111', '011111110', '000000000', '011111110'];

export const GLYPH_ROWS = 7;
const GLYPH_STEP = 6;

export const textCols = (text) => Math.max(0, text.length * GLYPH_STEP - 1);
export const canDraw = (char) => char in GLYPHS;

/** The lit dots of a word, as [column, row] from its top left. */
export function textCells(text) {
  return [...text].flatMap((char, index) =>
    [...(GLYPHS[char] ?? GLYPHS[' '])].flatMap((digit, row) => {
      const bits = parseInt(digit, 32);
      return [0, 1, 2, 3, 4].filter((col) => bits & (16 >> col)).map((col) => [index * GLYPH_STEP + col, row]);
    }),
  );
}

/** The lit dots of the crown, nine wide and seven high. */
export const CROWN_CELLS = CROWN_ROWS.flatMap((line, row) =>
  [...line].flatMap((dot, col) => (dot === '1' ? [[col, row]] : [])),
);

/** A word as SVG dots: `on` for lit, and `off` for the unlit board round it when `board` is set. */
export function dotsSvg(text, { board = false } = {}) {
  const lit = new Set(textCells(text).map(([col, row]) => `${col},${row}`));
  const cols = textCols(text);
  const dots = Array.from({ length: cols * GLYPH_ROWS }, (_, i) => [i % cols, Math.floor(i / cols)]).flatMap(([col, row]) => {
    const on = lit.has(`${col},${row}`);
    if (!on && (!board || col % GLYPH_STEP === GLYPH_STEP - 1)) return [];
    return [`<circle class="${on ? 'on' : 'off'}" cx="${col + 0.5}" cy="${row + 0.5}" r="${on ? 0.42 : 0.3}"/>`];
  });
  return `<svg viewBox="0 0 ${cols} ${GLYPH_ROWS}" aria-hidden="true" focusable="false">${dots.join('')}</svg>`;
}

/** Fills every [data-dots] element with its word. */
export function fillDots(root = document) {
  root.querySelectorAll('[data-dots]').forEach((el) => {
    el.innerHTML = dotsSvg(el.dataset.dots, { board: el.hasAttribute('data-board') });
  });
}

const CROWN_SHAPE =
  '<path d="M14 76 14 38 33 56 50 30 67 56 86 38 86 76Z"/><rect x="14" y="82" width="72" height="11" rx="5.5"/>' +
  '<circle cx="14" cy="27" r="9"/><circle cx="50" cy="17" r="9"/><circle cx="86" cy="27" r="9"/>';

/** The small crown, drawn beside a name. */
export const crownSvg = (size) =>
  `<svg class="crown" width="${size}" height="${size}" viewBox="0 0 100 100" aria-hidden="true" focusable="false">${CROWN_SHAPE}</svg>`;

export const crownGroup = (x, y, size) =>
  `<g class="crown" transform="translate(${x} ${y}) scale(${size / 100})">${CROWN_SHAPE}</g>`;
