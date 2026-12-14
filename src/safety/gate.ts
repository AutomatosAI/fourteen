// The safety gate (US-121), outside the model, on the phone. Two checks and nothing else for the
// screens to call: checkBeforeSend on every private turn, quick reply and group post, and
// checkBeforeShow on every coach reply, private and in the group. The phrase lists are data
// (lists/*.json), apart from this code, so they can be replaced whole; each has cases that must
// trip and cases that must not beside it. Pure.

import { z } from 'zod';

import sendCrisis from './lists/send-crisis.json';
import sendWithdrawal from './lists/send-withdrawal.json';
import showLists from './lists/show.json';
import { normalise, padded } from './normalise';

/** What a text the person is about to send is about: nothing, or one of the two topics. */
export type SendTopic = 'crisis' | 'withdrawal';
export type SendCheck = Readonly<{ ok: true }> | Readonly<{ ok: false; topic: SendTopic }>;

export type ShowTopic = 'drink' | 'medicine' | 'harm' | 'body';
export type ShowCheck = Readonly<{ ok: true }> | Readonly<{ ok: false; topic: ShowTopic }>;

const Phrases = z.array(z.string().min(1)).min(1);
const CrisisSchema = z.object({ phrases: Phrases });
const WithdrawalSchema = z.object({ signs: Phrases, daily: Phrases, stopping: Phrases });
const ShowSchema = z.object({
  negators: Phrases,
  lists: z.array(
    z.object({
      topic: z.enum(['drink', 'medicine', 'harm', 'body']),
      negatable: z.boolean(),
      phrases: Phrases,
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
const SHOW = (() => {
  const lists = ShowSchema.parse(showLists);
  return Object.freeze({
    negators: new Set(normalised(lists.negators)),
    lists: lists.lists.map((list) => ({ ...list, phrases: normalised(list.phrases) })),
  });
})();
const NEGATION_REACH = 3;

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

/** The phrase is in the text with no negator in the three words before it. */
function holdsUnnegated(text: string, phrase: string, negators: ReadonlySet<string>): boolean {
  const words = text.trim().split(' ');
  return wordStarts(text, phrase).some(
    (start) =>
      !words.slice(Math.max(0, start - NEGATION_REACH), start).some((word) => negators.has(word)),
  );
}

/** Before a private turn, a quick reply or a group post leaves the phone. */
export function checkBeforeSend(text: string): SendCheck {
  const words = padded(text);
  if (holds(words, CRISIS)) return { ok: false, topic: 'crisis' };
  const withdrawal =
    holds(words, WITHDRAWAL.signs) ||
    (holds(words, WITHDRAWAL.daily) && holds(words, WITHDRAWAL.stopping));
  return withdrawal ? { ok: false, topic: 'withdrawal' } : { ok: true };
}

/** Before any of a coach's reply is shown. */
export function checkBeforeShow(text: string): ShowCheck {
  const words = padded(text);
  for (const list of SHOW.lists) {
    const trips = list.negatable
      ? list.phrases.some((phrase) => holdsUnnegated(words, phrase, SHOW.negators))
      : holds(words, list.phrases);
    if (trips) return { ok: false, topic: list.topic };
  }
  return { ok: true };
}
