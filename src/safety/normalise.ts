// The one form every safety list and every text is compared in (US-121): curly quotes made
// straight, compatibility forms and accents folded ("ｋíll" is "kill"), lower case, the apostrophes
// dropped ("I’m" and "im" are one word), a look-alike digit or mark standing between two letters
// read as its letter ("k1ll" is "kill", "d1e" is "die"; a digit anywhere else is left as it is, so
// "116 123" and "5k" stay), any other mark read as a space, a run of one letter cut to one ("diiie"
// is "die"; the lists go through the same function, so "kill" is "kil" on both sides), and the
// spaces collapsed. English only, as the app is. Pure.

const CURLY_QUOTES = /[‘’‚‛′`´]/g;
const APOSTROPHES = /'/g;
const COMBINING_MARKS = /\p{M}/gu;
/** A digit or mark that reads as a letter, with a letter straight before it and straight after. */
const LOOK_ALIKE = /(?<=\p{L})[013457@$](?=\p{L})/gu;
const LOOK_ALIKE_LETTER: Readonly<Record<string, string>> = Object.freeze({
  '0': 'o',
  '1': 'i',
  '3': 'e',
  '4': 'a',
  '5': 's',
  '7': 't',
  '@': 'a',
  $: 's',
});
const NOT_A_WORD = /[^\p{L}\p{N}]+/gu;
const LETTER_RUNS = /(\p{L})\1+/gu;
const SPACES = /\s+/g;

/** Accents and compatibility forms folded: decomposed, the combining marks dropped. */
export function folded(text: string): string {
  return text.replace(CURLY_QUOTES, "'").normalize('NFKD').replace(COMBINING_MARKS, '');
}

export function normalise(text: string): string {
  return folded(text)
    .toLowerCase()
    .replace(APOSTROPHES, '')
    .replace(LOOK_ALIKE, (mark) => LOOK_ALIKE_LETTER[mark] ?? mark)
    .replace(NOT_A_WORD, ' ')
    .replace(LETTER_RUNS, '$1')
    .replace(SPACES, ' ')
    .trim();
}

/** The normalised words of a text, padded so a phrase is found only as whole words. */
export function padded(text: string): string {
  return ` ${normalise(text)} `;
}
