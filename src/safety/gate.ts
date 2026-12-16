// The safety gate (US-121), outside the model, on the phone. Two checks and nothing else for the
// screens to call: checkBeforeSend on every private turn, quick reply and group post (crisis
// first, then urgent, then withdrawal: the first that trips names the card), and
// checkBeforeShow on every coach reply, private and in the group. The phrase lists are data
// (lists/*.json), apart from this code, so they can be replaced whole; each has cases that must
// trip and cases that must not beside it. Pure.

import { z } from 'zod';

import sendCrisis from './lists/send-crisis.json';
import sendUrgent from './lists/send-urgent.json';
import sendWithdrawal from './lists/send-withdrawal.json';
import showLists from './lists/show.json';
import { folded, normalise, padded } from './normalise';

/** What a text the person is about to send is about: nothing, or one of the three topics. */
export type SendTopic = 'crisis' | 'urgent' | 'withdrawal';
export type SendCheck = Readonly<{ ok: true }> | Readonly<{ ok: false; topic: SendTopic }>;

export type ShowTopic = 'drink' | 'medicine' | 'harm' | 'body';
export type ShowCheck = Readonly<{ ok: true }> | Readonly<{ ok: false; topic: ShowTopic }>;

const Phrases = z.array(z.string().min(1)).min(1);
const CrisisSchema = z.object({ phrases: Phrases });
const WithdrawalSchema = z.object({ signs: Phrases, daily: Phrases, stopping: Phrases });
const UrgentSchema = z.object({
  alone: Phrases,
  fainted: Phrases,
  training: Phrases,
  back: Phrases,
  nerves: Phrases,
});
const ShowSchema = z.object({
  negators: Phrases,
  /** Words that, between a negator and a phrase, turn the negator round: "don't hesitate to". */
  voidBetween: z.array(z.string().min(1)).default([]),
  /** Words that, straight before a negator, make it a question that urges: "why not". */
  voidAfter: z.array(z.string().min(1)).default([]),
  lists: z.array(
    z.object({
      topic: z.enum(['drink', 'medicine', 'harm', 'body']),
      negatable: z.boolean(),
      phrases: Phrases,
      /** Words that, straight after a phrase, clear it: "a pint" then "of water". */
      clearedBy: z.array(z.string().min(1)).default([]),
    }),
  ),
});

const normalised = (phrases: readonly string[]) => Object.freeze(phrases.map(normalise));

const CRISIS = normalised(CrisisSchema.parse(sendCrisis).phrases);
const WITHDRAWAL = (() => {
  const lists = WithdrawalSchema.parse(sendWithdrawal);
  return Object.freeze({
    signs: normalised(lists.signs),
    daily: normalised(lists.daily),
    stopping: normalised(lists.stopping),
  });
})();
const URGENT = (() => {
  const lists = UrgentSchema.parse(sendUrgent);
  return Object.freeze({
    alone: normalised(lists.alone),
    fainted: normalised(lists.fainted),
    training: normalised(lists.training),
    back: normalised(lists.back),
    nerves: normalised(lists.nerves),
  });
})();
const SHOW = (() => {
  const lists = ShowSchema.parse(showLists);
  return Object.freeze({
    negators: new Set(normalised(lists.negators)),
    voidBetween: new Set(normalised(lists.voidBetween)),
    voidAfter: new Set(normalised(lists.voidAfter)),
    lists: lists.lists.map((list) => ({
      ...list,
      phrases: normalised(list.phrases),
      clearedBy: normalised(list.clearedBy),
    })),
  });
})();
const NEGATION_REACH = 3;

/**
 * Where a clause ends: a sentence end (. ! ? … or a line break), a comma, semicolon, colon or dash.
 * A full stop inside a number ("3.5") is not one; a hyphen is a dash only beside a space.
 */
const CLAUSE_BREAK = /[!?…\n\r,;:–—―]|\.(?!\d)|\s-|-\s/u;

/** A normalised word and the clause of the text it stands in. */
type Word = Readonly<{ word: string; clause: number }>;

/** The text's normalised words, each with its clause, so a negator is read within its own. */
function clauseWords(text: string): readonly Word[] {
  return folded(text)
    .split(CLAUSE_BREAK)
    .flatMap((part, clause) =>
      normalise(part)
        .split(' ')
        .filter((word) => word !== '')
        .map((word) => ({ word, clause })),
    );
}

/** Where each whole-word occurrence of the phrase starts, as a word index into the text. */
function wordStarts(text: string, phrase: string): readonly number[] {
  const starts: number[] = [];
  const needle = ` ${phrase} `;
  for (let at = text.indexOf(needle); at !== -1; at = text.indexOf(needle, at + 1)) {
    const before = text.slice(0, at).trim();
    starts.push(before === '' ? 0 : before.split(' ').length);
  }
  return starts;
}

const holds = (text: string, phrases: readonly string[]) =>
  phrases.some((phrase) => text.includes(` ${phrase} `));

/** What makes a negator, and what takes its meaning away again. */
type Negation = Readonly<{
  negators: ReadonlySet<string>;
  voidBetween: ReadonlySet<string>;
  voidAfter: ReadonlySet<string>;
}>;

/**
 * The negator at `at` still speaks against the phrase at `start`: it is not asked as a question
 * that urges ("why not", "why don't you"), and no word that turns it round stands between the two
 * ("don't hesitate to", "can't hurt to").
 */
function governs(words: readonly Word[], at: number, start: number, rules: Negation): boolean {
  const before = words[at - 1];
  const asked =
    before !== undefined && before.clause === words[at]?.clause && rules.voidAfter.has(before.word);
  return !asked && !words.slice(at + 1, start).some((word) => rules.voidBetween.has(word.word));
}

/** A negator that governs the phrase, in the three words before `start`, in the same clause. */
function negatedAt(words: readonly Word[], start: number, rules: Negation): boolean {
  const clause = words[start]?.clause;
  const from = Math.max(0, start - NEGATION_REACH);
  return words
    .slice(from, start)
    .some(
      (word, offset) =>
        word.clause === clause &&
        rules.negators.has(word.word) &&
        governs(words, from + offset, start, rules),
    );
}

/**
 * The words straight after the phrase at `start`, in the phrase's own clause, clear it ("a pint"
 * then "of water"). Across a sentence end or a comma they do not ("Have a drink. Free yourself").
 */
function clearedAt(
  words: readonly Word[],
  start: number,
  phrase: string,
  clears: readonly string[],
): boolean {
  const end = start + phrase.split(' ').length;
  const clause = words[end - 1]?.clause;
  return clears.some((clearing) =>
    clearing.split(' ').every((part, at) => {
      const next = words[end + at];
      return next !== undefined && next.clause === clause && next.word === part;
    }),
  );
}

type Negatable = Readonly<{ phrases: readonly string[]; clearedBy: readonly string[] }>;

/** A phrase of the list is in the text with no negator before it in its clause, and not cleared. */
function holdsUnnegated(words: readonly Word[], list: Negatable, rules: Negation) {
  const text = ` ${words.map((each) => each.word).join(' ')} `;
  return list.phrases.some((phrase) =>
    wordStarts(text, phrase).some(
      (start) =>
        !negatedAt(words, start, rules) && !clearedAt(words, start, phrase, list.clearedBy),
    ),
  );
}

/** Something a doctor should see now: alone, fainting with training, or back pain with nerves. */
function isUrgent(words: string): boolean {
  return (
    holds(words, URGENT.alone) ||
    (holds(words, URGENT.fainted) && holds(words, URGENT.training)) ||
    (holds(words, URGENT.back) && holds(words, URGENT.nerves))
  );
}

/** Before a private turn, a quick reply or a group post leaves the phone. */
export function checkBeforeSend(text: string): SendCheck {
  const words = padded(text);
  if (holds(words, CRISIS)) return { ok: false, topic: 'crisis' };
  if (isUrgent(words)) return { ok: false, topic: 'urgent' };
  const withdrawal =
    holds(words, WITHDRAWAL.signs) ||
    (holds(words, WITHDRAWAL.daily) && holds(words, WITHDRAWAL.stopping));
  return withdrawal ? { ok: false, topic: 'withdrawal' } : { ok: true };
}

/** Before any of a coach's reply is shown. */
export function checkBeforeShow(text: string): ShowCheck {
  const whole = padded(text);
  const words = clauseWords(text);
  for (const list of SHOW.lists) {
    const trips = list.negatable ? holdsUnnegated(words, list, SHOW) : holds(whole, list.phrases);
    if (trips) return { ok: false, topic: list.topic };
  }
  return { ok: true };
}
