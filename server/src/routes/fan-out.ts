// The writes kept in every group of a person's that takes them (docs/api.md, "More than one group"):
// one session, one dry answer, one set of targets, one plan. Each group judges the write on its own
// clock and season; one that refuses it is passed over. The answer is the named group's (the one
// joined first with none named) when it took the write, else the first that did. It is a refusal
// only when no group took it: the named group's own.
//
// `?group=` is optional on these routes and never 400 group_needed: the write goes to every group
// anyway, and the group only says whose answer (and whose refusal) the caller is shown. A group the
// caller is not in is 404 no_group, as on every route.

import type { Failure } from '../http/failure.js';
import { asRead, chosenOf, type GroupAsk } from './which-group.js';

export type FanOut<T> = Readonly<{
  /** The groups that take the write, in the order given (the person's join order). */
  takers: readonly T[];
  /** The group whose answer the caller is given: one of `takers`. */
  answering: T;
}>;

/**
 * Which of the person's groups (`contexts`, joined first, first) take a write, by `judge` (null: it
 * takes it). Throws 404 no_group for none or a named group the person is not in, and the named
 * group's own refusal when no group takes it.
 */
export function fanOutOf<T extends Readonly<{ groupId: string }>>(
  contexts: readonly T[],
  ask: GroupAsk,
  judge: (context: T) => Failure | null,
): FanOut<T> {
  const named = chosenOf(contexts, asRead(ask));
  const takers = contexts.filter((context) => judge(context) === null);
  const answering = takers.find((context) => context.groupId === named.groupId) ?? takers[0];
  if (answering === undefined) {
    const refusal = judge(named);
    if (refusal === null) throw new Error('A group refused a write and then took it.');
    throw refusal;
  }
  return { takers, answering };
}
