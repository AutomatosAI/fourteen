// The dot numerals (C-Crown: "Only the week score on Today, the crown, the wordmark and the app icon
// use dots"; since PRD-004 the score in the dot ring and Me's bests too): each digit a 5 × 7 grid of
// dots, lit or not, as the week score is drawn on C-08. The smallest allowed pitch is 7, so a digit
// stands 49 pt tall. Pure: which dots are lit, and where.

/** Each digit's seven rows, five columns, '#' lit. */
const GLYPHS: Readonly<Record<string, readonly string[]>> = Object.freeze({
  '0': ['.###.', '#...#', '#..##', '#.#.#', '##..#', '#...#', '.###.'],
  '1': ['..#..', '.##..', '..#..', '..#..', '..#..', '..#..', '.###.'],
  '2': ['.###.', '#...#', '....#', '...#.', '..#..', '.#...', '#####'],
  '3': ['#####', '...#.', '..#..', '...#.', '....#', '#...#', '.###.'],
  '4': ['...#.', '..##.', '.#.#.', '#..#.', '#####', '...#.', '...#.'],
  '5': ['#####', '#....', '####.', '....#', '....#', '#...#', '.###.'],
  '6': ['..##.', '.#...', '#....', '####.', '#...#', '#...#', '.###.'],
  '7': ['#####', '....#', '...#.', '..#..', '.#...', '.#...', '.#...'],
  '8': ['.###.', '#...#', '#...#', '.###.', '#...#', '#...#', '.###.'],
  '9': ['.###.', '#...#', '#...#', '.####', '....#', '...#.', '.##..'],
});

export const GLYPH_COLUMNS = 5;
export const GLYPH_ROWS = 7;
/** One empty column between two digits. */
const GAP_COLUMNS = 1;
/** The smallest pitch the design allows (C-Crown): a digit 49 pt tall. */
export const DOT_PITCH_MIN = 7;

export type Dot = Readonly<{ column: number; row: number; lit: boolean }>;

/** Every dot of a whole number's digits, left to right; a negative or broken number draws 0. */
export function dotsOf(value: number): readonly Dot[] {
  const digits = Number.isInteger(value) && value >= 0 ? String(value) : '0';
  return [...digits].flatMap((digit, index) => {
    const glyph = GLYPHS[digit] ?? GLYPHS['0'] ?? [];
    const left = index * (GLYPH_COLUMNS + GAP_COLUMNS);
    return glyph.flatMap((row, rowIndex) =>
      [...row].map((cell, column) => ({ column: left + column, row: rowIndex, lit: cell === '#' })),
    );
  });
}

/** How many columns the number's dots take. */
export function columnsOf(value: number): number {
  const digits = Number.isInteger(value) && value >= 0 ? String(value).length : 1;
  return digits * GLYPH_COLUMNS + (digits - 1) * GAP_COLUMNS;
}
