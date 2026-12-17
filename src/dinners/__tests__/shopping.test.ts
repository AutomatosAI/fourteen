// The shopping list (PRD-004 US-404): its aisles in the order a shop is walked, its plain text, the
// ticks kept on the phone, and the words of the week's card and the row on Recipes.

import { describe, expect, it } from 'vitest';

import { BookSchema } from '../../book/schemas';
import { bookItem } from '../../book/__tests__/fixtures';
import { readKept, writeKept } from '../../lib/kept';
import { PHONE_CHOICES } from '../../session/leave';
import { memoryStorage } from '../../storage/encrypted-storage';
import { cardWords, entrySummary } from '../card';
import type { Dinners } from '../content';
import { savedAs } from '../saved';
import type { KeptDinners } from '../schemas';
import { keysOf, listText, sameList, shoppingList } from '../shopping';
import { DINNERS_COPY } from '../strings';
import { cleared, ticksFor, TICKS_STORAGE_KEY, TicksSchema, toggled, type Ticks } from '../ticks';
import { CHOICES, DINNERS, MONDAY, NEXT_MONDAY, TRAY_BAKE } from './fixtures';

const SAM = 'user_sam';
const LIST = shoppingList(DINNERS);
const KEYS = keysOf(LIST);
const ONIONS = 'veg_and_fruit:2 red onions';
const IDLE = { asking: null, ended: null };
const KEPT: KeptDinners = { kind: 'kept', content: DINNERS, by: null };

describe('the list', () => {
  it('is by aisle in the shop’s order, whatever order Chef wrote', () => {
    expect(LIST.map((each) => each.aisle)).toEqual(['veg_and_fruit', 'meat_and_fish']);
    expect(LIST[0]?.items.map((item) => item.words)).toEqual(['2 red onions', 'lemons']);
  });

  it('gives the same item written twice two ticks', () => {
    const milk = { item: 'milk', amount: null };
    const twice: Dinners = {
      ...DINNERS,
      shopping: [{ aisle: 'dairy_and_eggs', items: [milk, milk] }],
    };
    expect(new Set(keysOf(shoppingList(twice))).size).toBe(2);
  });

  it('is shared as plain text, every item and no tick', () => {
    expect(listText(LIST)).toBe(
      'Shopping list\n\nVeg and fruit\n- 2 red onions\n- lemons\n\nMeat and fish\n- 8 chicken thighs',
    );
  });

  it('knows when two weeks’ lists are the same', () => {
    expect(sameList(DINNERS, { ...DINNERS, nights: DINNERS.nights.slice(0, 1) })).toBe(true);
    expect(sameList(DINNERS, { ...DINNERS, shopping: DINNERS.shopping.slice(0, 1) })).toBe(false);
  });
});

describe('the ticks', () => {
  const at = { owner: SAM, week: MONDAY, today: MONDAY };
  const one = toggled(null, { ...at, key: ONIONS, list: KEYS });

  it('are kept in the phone’s store for their own person and week', () => {
    const store = memoryStorage();
    writeKept(store, TICKS_STORAGE_KEY, one);
    const read = readKept<Ticks>(store, TICKS_STORAGE_KEY, TicksSchema, null);
    expect([...ticksFor(read, SAM, MONDAY)]).toEqual([ONIONS]);
    expect(ticksFor(read, SAM, NEXT_MONDAY).size).toBe(0);
    expect(ticksFor(read, 'user_bob', MONDAY).size).toBe(0);
  });

  it('come off with a second tap, and all together', () => {
    expect(ticksFor(toggled(one, { ...at, key: ONIONS, list: KEYS }), SAM, MONDAY).size).toBe(0);
    expect(ticksFor(cleared(one, at), SAM, MONDAY).size).toBe(0);
  });

  it('drop what is no longer on the list, and the weeks gone by', () => {
    const changed = toggled(one, { ...at, key: 'bakery:bread', list: ['bakery:bread'] });
    expect([...ticksFor(changed, SAM, MONDAY)]).toEqual(['bakery:bread']);
    const later = { owner: SAM, week: '2027-02-01', today: '2027-02-01' };
    const next = toggled(one, { ...later, key: ONIONS, list: KEYS });
    expect(Object.keys(next?.weeks ?? {})).toEqual(['2027-02-01']);
  });

  it('go with everything else when the person leaves: no entry of theirs is a phone choice', () => {
    expect(PHONE_CHOICES).not.toContain(TICKS_STORAGE_KEY);
  });
});

describe('the week’s card and the row on Recipes', () => {
  const card = { week: MONDAY, planner: IDLE, draft: null, kept: KEPT };

  it('name each dinner against its day', () => {
    const words = cardWords(card);
    expect(words.nights[0]?.words).toBe('Mon: Chicken and chickpea tray bake');
    expect(words.line).toBeNull();
    expect(words.action).toBe(DINNERS_COPY.open);
  });

  it('offer planning with none, or with nothing read yet', () => {
    for (const kept of [undefined, { kind: 'none' } as const]) {
      const words = cardWords({ ...card, kept });
      expect(words).toEqual({
        line: DINNERS_COPY.entryLine,
        nights: [],
        action: DINNERS_COPY.entry,
      });
    }
  });

  it('say when Chef is writing, and when a draft waits', () => {
    const planner = { asking: { week: MONDAY, choices: CHOICES }, ended: null };
    expect(cardWords({ ...card, planner }).line).toBe(DINNERS_COPY.entryWriting);
    const draft = { week: MONDAY, content: DINNERS, replyId: null, choices: CHOICES };
    expect(cardWords({ ...card, draft }).line).toBe(DINNERS_COPY.entryReady);
    expect(entrySummary({ writing: true, ready: true, kept: KEPT })).toBe(
      DINNERS_COPY.entryWriting,
    );
    expect(entrySummary({ writing: false, ready: true, kept: KEPT })).toBe(DINNERS_COPY.entryReady);
    expect(entrySummary({ writing: false, ready: false, kept: KEPT })).toBe('3 nights planned');
  });
});

describe('a dinner saved to the book', () => {
  it('is found again by its content, in the person’s own part only', () => {
    const item = bookItem('b-1', { content: TRAY_BAKE, by: null });
    expect(savedAs(TRAY_BAKE, BookSchema.parse({ mine: [item], group: [] }))).toBe('b-1');
    expect(savedAs(TRAY_BAKE, BookSchema.parse({ mine: [], group: [item] }))).toBeNull();
    expect(savedAs(TRAY_BAKE, undefined)).toBeNull();
  });
});
