// A thing someone adds to the group's list (PRD-009 US-904): tidied, held to the contract's lengths
// and to what the safety gate lets every phone show, before it is sent; and what a refusal says.
// The server holds it to the book's word rules as well. Pure.

import { isApiError, userMessage } from '../api/errors';
import { line } from '../book/content';
import { screenedLine } from '../book/screen-content';
import { itemWords, type Aisle } from '../dinners/content';
import type { AddBody } from './schemas';
import { GROUP_LIST_COPY } from './strings';

export const ITEM_MOST = 60;
export const AMOUNT_MOST = 30;

export type Typed = Readonly<{ item: string; amount: string; aisle: Aisle }>;

export type Addable =
  | Readonly<{ kind: 'body'; body: AddBody }>
  /** Nothing typed yet. */
  | Readonly<{ kind: 'empty' }>
  | Readonly<{ kind: 'refused'; words: string }>;

export function addableOf({ item, amount, aisle }: Typed): Addable {
  const name = item.trim();
  const much = amount.trim() === '' ? null : amount.trim();
  if (name === '') return { kind: 'empty' };
  const fits =
    line(1, ITEM_MOST).safeParse(name).success &&
    (much === null || line(1, AMOUNT_MOST).safeParse(much).success);
  if (!fits) return { kind: 'refused', words: GROUP_LIST_COPY.invalid };
  if (screenedLine(itemWords({ item: name, amount: much })) === null) {
    return { kind: 'refused', words: GROUP_LIST_COPY.held };
  }
  return { kind: 'body', body: { aisle, item: name, amount: much } };
}

const REFUSALS: Readonly<Record<string, string>> = Object.freeze({
  list_full: GROUP_LIST_COPY.full,
  invalid_request: GROUP_LIST_COPY.invalid,
  not_found: GROUP_LIST_COPY.gone,
});

export function addRefusalWords(error: unknown): string {
  const code = isApiError(error) ? (error.code ?? '') : '';
  return Object.hasOwn(REFUSALS, code) ? (REFUSALS[code] as string) : userMessage(error);
}
