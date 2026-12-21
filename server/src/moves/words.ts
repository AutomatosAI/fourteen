// wger's words as plain text (PRD-004 US-414). The steps arrive as HTML and an author as any text:
// both untrusted. Every tag, comment, script and style goes, character codes are read as the
// characters they mean, anything that looks like a tag after that goes too, and no angle bracket is
// left. What is kept is text, shown as text. Pure.
//
// The steps are used whole or not at all: more than STEPS_MAX lines, a line too long, a web address
// in them, or a word the book refuses (calories, a body measure, a weight to lift:
// book/content.ts) and the move has no steps.

import { breaksWordRules } from '../book/content.js';
import { oneLineOf } from '../text/names.js';
import { AUTHOR_MAX, NO_AUTHOR } from './licences.js';

export const STEPS_MAX = 20;
export const STEP_MAX_CHARS = 1000;
/** The longest HTML read; longer is no steps. */
export const HTML_MAX_CHARS = 10_000;

const NAMED: ReadonlyMap<string, string> = new Map([
  ['amp', '&'], ['lt', '<'], ['gt', '>'], ['quot', '"'], ['apos', "'"], ['nbsp', ' '],
  ['deg', '°'], ['ndash', '–'], ['mdash', '—'], ['hellip', '…'],
  ['lsquo', '‘'], ['rsquo', '’'], ['ldquo', '“'], ['rdquo', '”'], ['frac12', '½'],
]);
const CODE = /&(?:#(\d{1,7})|#x([0-9a-f]{1,6})|([a-z][a-z0-9]{1,15}));/giu;
const HIDDEN = /<!--[\s\S]*?(?:-->|$)|<(script|style)\b[\s\S]*?(?:<\/\1\s*>|$)/giu;
const BREAKS = /<\/?(?:p|li|ul|ol|div|br|h[1-6]|tr|table)\b[^>]*>/giu;
const TAG = /<[^<>]*>/gu;
const UNSEEN = /[\p{Cf}\p{Default_Ignorable_Code_Point}]/gu;
/** "1." or "1)", a dash or a bullet that led a list line: the app numbers the steps itself. */
const LED_BY = /^(?:\d{1,2}[.)]\s+|[-*•–]\s+)/u;
const HEADING = /^(?:steps|instructions|description|execution|how to)\s*:?$/iu;
const ADDRESS = /https?:|\bwww\./iu;

function characterOf(code: number): string {
  const allowed = code <= 0x10ffff && !(code >= 0xd800 && code <= 0xdfff) && code !== 0;
  return allowed ? String.fromCodePoint(code) : ' ';
}

const decoded = (text: string): string =>
  text.replace(CODE, (whole, decimal?: string, hex?: string, name?: string) => {
    if (decimal !== undefined) return characterOf(Number(decimal));
    if (hex !== undefined) return characterOf(Number.parseInt(hex, 16));
    return NAMED.get((name ?? '').toLowerCase()) ?? whole;
  });

/** Text with its markup gone, each block on a line of its own. */
function plainOf(html: string): string {
  const once = html.replace(HIDDEN, ' ').replace(BREAKS, '\n').replace(TAG, '');
  return decoded(once).replace(HIDDEN, ' ').replace(BREAKS, '\n').replace(TAG, '').replace(/[<>]/gu, '').replace(UNSEEN, '');
}

/** The exercise's steps as plain lines, or null when there are none to use. */
export function stepsOf(html: string): readonly string[] | null {
  if (html.length > HTML_MAX_CHARS) return null;
  const lines = plainOf(html)
    .split('\n')
    .map((line) => oneLineOf(line).replace(LED_BY, ''))
    .filter((line) => line !== '' && !HEADING.test(line));
  if (lines.length === 0 || lines.length > STEPS_MAX) return null;
  if (lines.some((line) => [...line].length > STEP_MAX_CHARS || ADDRESS.test(line))) return null;
  return breaksWordRules(lines) ? null : lines;
}

/** Words from outside (a move's name, a muscle, a kind of kit) as one line of plain text; null when
 * nothing is left, or more than `max` characters are. */
export function plainLineOf(text: string, max: number): string | null {
  if (text.length > HTML_MAX_CHARS) return null;
  const line = oneLineOf(plainOf(text));
  const length = [...line].length;
  return length === 0 || length > max ? null : line;
}

/** Who made it, on one line of plain text; "wger contributors" when wger names nobody. */
export function authorOf(text: string | null | undefined): string {
  const characters = [...oneLineOf(plainOf((text ?? '').slice(0, HTML_MAX_CHARS)))];
  if (characters.length === 0) return NO_AUTHOR;
  return characters.length <= AUTHOR_MAX ? characters.join('') : `${characters.slice(0, AUTHOR_MAX - 1).join('')}…`;
}
