// A week's dinners and a programme as the contract shows them, long ones near the size limit, and a
// coach who answers a draft with made-up text, for the tests.

import type { RecordedCall } from '../../../automatos/__tests__/support/fake-core.js';
import type { Harness } from '../../../__tests__/support/harness.js';
import { RECIPE, WORKOUT } from '../../../book/__tests__/support/fixtures.js';
import type { Night } from '../../../dinners/content.js';

export const REPLY_ID = '2b4c6d8e-0f1a-4b3c-8d5e-6f7a8b9c0d1e';

const SHOPPING = [
  { aisle: 'veg_and_fruit', items: [{ item: 'red onions', amount: '2' }] },
  { aisle: 'tins_and_jars', items: [{ item: 'chickpeas', amount: null }] },
];

/** Dinners for these nights, the second from the first one's leftovers. */
export const dinnersFor = (...days: readonly Night[]) => ({
  kind: 'dinners',
  nights: days.map((day, at) => ({ day, recipe: { ...RECIPE }, leftoversFrom: at === 1 ? (days[0] ?? null) : null })),
  shopping: SHOPPING,
});

export const PROGRAMME = Object.freeze({
  kind: 'programme',
  title: 'Four weeks, stronger legs',
  weeks: 4,
  sessions: [{ ...WORKOUT }, { ...WORKOUT, title: 'Legs again' }],
  stepUp: { reps: 2, seconds: 10, extraRoundAt: [3] },
  note: null,
});

/** A whole week with long steps in every recipe: some 35 KB, near the most a draft may be. */
export const longDinners = () => {
  const week = dinnersFor('mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun');
  const steps = Array.from({ length: 12 }, (_, at) => `${at + 1}. ${'Stir. '.repeat(45)}`.slice(0, 280).trim());
  return { ...week, nights: week.nights.map((night) => ({ ...night, recipe: { ...night.recipe, steps, ingredients: Array.from({ length: 25 }, (_, at) => ({ item: `ingredient number ${at}`, amount: '200 g' })) } })) };
};

/** The coach answers each call in turn with these texts (the last again after them), in pieces of
 * `piece` characters, in a conversation of the draft's own. */
export function answers(h: Harness, texts: readonly string[], piece = 10_000): void {
  let calls = 0;
  h.core.world.chatLines = (call) => {
    const text = texts[Math.min(calls, texts.length - 1)] ?? '';
    calls += 1;
    const chatId = (call.body as { id?: string }).id ?? 'chat-draft-1';
    const pieces = Array.from({ length: Math.ceil(text.length / piece) }, (_, at) => text.slice(at * piece, (at + 1) * piece));
    return [`d:${JSON.stringify({ type: 'chat-id', chatId, messageId: REPLY_ID })}`, ...pieces.map((one) => `0:${JSON.stringify(one)}`)];
  };
}

export const chatCalls = (h: Harness): RecordedCall[] => h.core.calls().filter((call) => call.url.endsWith('/api/chat'));
export const sentText = (call: RecordedCall | undefined): string => (call?.body as { message: { content: string } }).message.content;
