// Whether a row's square goes above its words (PictureRow.tsx). Text grows without a limit, and on a
// narrow phone at the large sizes a square beside it leaves room for only a few letters a line. Pure.

/** What a row beside its square is not words: the screen's and card's edges, square, gaps, chevron. */
const NOT_WORDS = 144;
/** The least room for words, at the usual text size, that still reads; it grows with the text. */
const WORDS_LEAST = 100;

export const rowStacks = (width: number, fontScale: number): boolean =>
  width - NOT_WORDS < WORDS_LEAST * fontScale;
