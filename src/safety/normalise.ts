// The one form every safety list and every text is compared in (US-121): lower case, curly quotes
// made straight and then dropped with the other apostrophes ("I’m" and "im" are one word), any
// other mark read as a space, a run of one letter cut to one ("diiie" is "die"; the lists go
// through the same function, so "kill" is "kil" on both sides), and the spaces collapsed. English
// only, as the app is. Pure.

const CURLY_QUOTES = /[‘’‚‛′`´]/g;
const APOSTROPHES = /'/g;
const NOT_A_WORD = /[^\p{L}\p{N}]+/gu;
const LETTER_RUNS = /(\p{L})\1+/gu;
const SPACES = /\s+/g;

export function normalise(text: string): string {
  return text
    .normalize('NFKC')
    .toLowerCase()
    .replace(CURLY_QUOTES, "'")
    .replace(APOSTROPHES, '')
    .replace(NOT_A_WORD, ' ')
    .replace(LETTER_RUNS, '$1')
    .replace(SPACES, ' ')
    .trim();
}

/** The normalised words of a text, padded so a phrase is found only as whole words. */
export function padded(text: string): string {
  return ` ${normalise(text)} `;
}
