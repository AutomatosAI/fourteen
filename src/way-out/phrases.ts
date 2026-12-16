// The two short exact phrase lists of the way-out card (PRD-003 US-306), built and tested as the
// safety gate's are (src/safety): data (lists/*.json) with trip and pass cases beside each, matched
// on whole words in the one form every text is compared in (src/safety/normalise.ts). What the
// person wrote is read on the phone only, and nothing about a match is sent or logged. Pure.

import { z } from 'zod';

import { normalise, padded } from '../safety/normalise';
import slipList from './lists/slip.json';
import wantsOutList from './lists/wants-out.json';

const Phrases = z.array(z.string().min(1)).min(1);
const WantsOutSchema = z.object({ phrases: Phrases });
const SlipSchema = z.object({ phrases: Phrases, clearedBy: z.array(z.string().min(1)) });

const normalised = (phrases: readonly string[]) => Object.freeze(phrases.map(normalise));

const WANTS_OUT = normalised(WantsOutSchema.parse(wantsOutList).phrases);
const SLIP = (() => {
  const list = SlipSchema.parse(slipList);
  return Object.freeze({
    phrases: normalised(list.phrases),
    clearedBy: normalised(list.clearedBy),
  });
})();

/** Every place a whole-word phrase stands in the padded text, as the text after it. */
function aftersOf(text: string, phrase: string): readonly string[] {
  const needle = ` ${phrase} `;
  const afters: string[] = [];
  for (let at = text.indexOf(needle); at !== -1; at = text.indexOf(needle, at + 1)) {
    afters.push(text.slice(at + needle.length - 1));
  }
  return afters;
}

/** A phrase stands in the text with none of the clearing words straight after it. */
function holdsUncleared(text: string, phrases: readonly string[], clears: readonly string[]) {
  return phrases.some((phrase) =>
    aftersOf(text, phrase).some((after) => !clears.some((clear) => after.startsWith(` ${clear} `))),
  );
}

/** The person says they want out of the group. */
export function wantsOut(text: string): boolean {
  return holdsUncleared(padded(text), WANTS_OUT, []);
}

/** The person tells of a slip: a drink had. */
export function toldASlip(text: string): boolean {
  return holdsUncleared(padded(text), SLIP.phrases, SLIP.clearedBy);
}
