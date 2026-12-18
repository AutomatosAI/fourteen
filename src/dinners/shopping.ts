// The week's shopping list as it is drawn and shared (PRD-004 US-404): the aisles in the order a
// shop is walked (content.ts AISLES), each item with its amount and the key its tick is kept by.
// Shared, it is plain text, every item and no tick: what is ticked stays on the phone. Pure.

import { AISLES, itemWords, type Aisle, type Dinners } from './content';
import { SHOPPING_COPY } from './strings';

export type ListItem = Readonly<{ key: string; words: string }>;
export type ListAisle = Readonly<{ aisle: Aisle; items: readonly ListItem[] }>;

/** Each item's key: its aisle and words, and which one it is when the same is there twice. */
function keyed(aisle: Aisle, words: readonly string[]): readonly ListItem[] {
  return words.map((each, index) => {
    const before = words.slice(0, index).filter((other) => other === each).length;
    const base = `${aisle}:${each}`;
    return { key: before === 0 ? base : `${base}:${before + 1}`, words: each };
  });
}

export function shoppingList(dinners: Dinners): readonly ListAisle[] {
  return AISLES.flatMap((aisle) => {
    const found = dinners.shopping.find((each) => each.aisle === aisle);
    return found === undefined ? [] : [{ aisle, items: keyed(aisle, found.items.map(itemWords)) }];
  });
}

export function keysOf(list: readonly ListAisle[]): readonly string[] {
  return list.flatMap((each) => each.items.map((item) => item.key));
}

/** True when two weeks' dinners have the same list: their ticks still stand. */
export function sameList(one: Dinners, other: Dinners): boolean {
  return keysOf(shoppingList(one)).join('\n') === keysOf(shoppingList(other)).join('\n');
}

/** The list as plain text for the phone's share sheet. */
export function listText(list: readonly ListAisle[]): string {
  const aisles = list.map((each) =>
    [SHOPPING_COPY.aisles[each.aisle], ...each.items.map((item) => `- ${item.words}`)].join('\n'),
  );
  return [SHOPPING_COPY.title, ...aisles].join('\n\n');
}
