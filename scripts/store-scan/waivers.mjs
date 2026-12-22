// What a person has looked at and accepted (waivers.json), and the rules that keep it honest.
// The scanner reads words, so it is sometimes wrong. A waiver says where and why, in one of two
// kinds:
//
// - a text (`file` and `text`): the scanner takes these exact words for something they are not, an
//   email field's "you@example.com" for unfinished copy. The words are taken out of the scanned
//   copy (assemble.mjs) and nothing else is, so the same rule still finds a second case: the
//   scanner names only the first place it meets a rule, and a waiver for that place alone would
//   hide every later one. No line number is kept: an edit above the words does not matter.
// - a claim about the whole app (`proof`, no `text`): the scanner says something is missing, or
//   there, that is not so. `proof` is a list of files and the words that must be in each. The day
//   one goes, the waiver goes with it and the finding is back. A claim answers its rule for the
//   whole app, so a second case of that rule is not reported: where the rule was set off by some
//   words, name the words.
//
// Every waiver names who accepted it and the day the code was last read for it. After 180 days
// (the scanner's own limit) it is listed as due another look. That alone never fails the scan: a
// date must not turn a change red that has nothing to do with it. A waiver that no longer fits (its
// words or its proof gone, or a claim's finding not reported any more) does, until it is taken out.

import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';

export const LOOK_AGAIN_DAYS = 180;
const DAY_MS = 24 * 60 * 60 * 1000;
const SEVERITIES = ['critical', 'high'];
const REQUIRED = ['finding_id', 'severity', 'reason', 'reviewed_by', 'checked_on'];
const DATE = /^\d{4}-\d{2}-\d{2}$/;

const isText = (value) => typeof value === 'string' && value.trim() !== '';
const dayOf = (date) => (DATE.test(date) ? Date.parse(`${date}T00:00:00Z`) : Number.NaN);

/** What is said about a waiver: its finding, and its file when it is about words. */
export function nameOf(waiver) {
  const id = isText(waiver.finding_id) ? waiver.finding_id : 'a waiver with no finding_id';
  return isText(waiver.file) ? `${id} (${waiver.file})` : id;
}

/** A waiver about the whole app, and not about some words in one file. */
export function isClaim(waiver) {
  return waiver.text === undefined;
}

/** Whether the code was last read for this waiver longer ago than the scanner's own limit. */
export function isDue(waiver, today) {
  return dayOf(today) - dayOf(waiver.checked_on) > LOOK_AGAIN_DAYS * DAY_MS;
}

function kindProblems(waiver) {
  if (!isClaim(waiver)) {
    return isText(waiver.file) && isText(waiver.text)
      ? []
      : ['text needs its file, both not empty'];
  }
  const { proof } = waiver;
  const whole =
    Array.isArray(proof) &&
    proof.length > 0 &&
    proof.every((item) => isText(item?.file) && isText(item?.text));
  return whole ? [] : ['it needs a text in a file, or a proof (each a file and a text in it)'];
}

/** Why a waiver as written cannot be used: [] when it can. */
export function shapeProblems(waiver) {
  const missing = REQUIRED.filter((key) => !isText(waiver[key]));
  if (missing.length > 0) return [`missing ${missing.join(', ')}`];
  if (!SEVERITIES.includes(waiver.severity)) return ['severity is critical or high'];
  if (Number.isNaN(dayOf(waiver.checked_on))) return ['checked_on is not a YYYY-MM-DD date'];
  return kindProblems(waiver);
}

/** Why a claim's proof does not hold in the repository at `root`: [] when all of it does. */
export function proofProblems(root, waiver) {
  return (waiver.proof ?? []).flatMap(({ file, text }) => {
    const full = path.join(root, file);
    const holds = existsSync(full) && readFileSync(full, 'utf8').includes(text);
    return holds ? [] : [`its proof is gone: ${file} does not hold "${text}"`];
  });
}

/**
 * The waivers that can be used, and what is wrong with the others.
 * @param {{ root: string, waivers: readonly object[] }} input
 * @returns {{ usable: readonly object[], problems: readonly string[] }}
 */
export function readWaivers({ root, waivers }) {
  const claims = waivers.filter(isClaim).map((waiver) => waiver.finding_id);
  const judged = waivers.map((waiver) => {
    const shape = shapeProblems(waiver);
    const twice = isClaim(waiver) && claims.filter((id) => id === waiver.finding_id).length > 1;
    const found = shape.length > 0 ? shape : proofProblems(root, waiver);
    return { waiver, problems: twice ? [...found, 'it is written twice'] : found };
  });
  return {
    usable: judged.filter(({ problems }) => problems.length === 0).map(({ waiver }) => waiver),
    problems: judged.flatMap(({ waiver, problems }) =>
      problems.map((problem) => `${nameOf(waiver)}: ${problem}`),
    ),
  };
}
