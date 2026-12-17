// A change to the group's goal, or to a member's figure, refused for a reason the app is told
// (docs/api.md, "The group's goal"), and the answer each is given. No message repeats a title or a
// figure.

import { Failure, noGroup, ownerOnly } from '../http/failure.js';
import { MESSAGES } from '../strings.js';

export type GoalRefusalReason = 'no_group' | 'owner_only' | 'no_goal' | 'currency_differs' | 'not_sharing';

export class GoalRefusal extends Error {
  readonly reason: GoalRefusalReason;

  constructor(reason: GoalRefusalReason) {
    super(`Refused: ${reason}.`);
    this.name = 'GoalRefusal';
    this.reason = reason;
  }
}

export const GOAL_MESSAGES = {
  noGoal: 'Your group has no goal now.',
  currencyDiffers: "Your group's goal is in another money, so your figure can't be added to it.",
} as const;

const FAILURES: Readonly<Record<GoalRefusalReason, () => Failure>> = {
  no_group: noGroup,
  owner_only: ownerOnly,
  no_goal: () => new Failure(409, 'no_goal', GOAL_MESSAGES.noGoal),
  currency_differs: () => new Failure(409, 'currency_differs', GOAL_MESSAGES.currencyDiffers),
  not_sharing: () => new Failure(409, 'not_sharing', MESSAGES.notSharing),
};

/** A goal change, its refusal answered with its own code; anything else is thrown on. */
export async function goalChange<T>(change: Promise<T>): Promise<T> {
  try {
    return await change;
  } catch (error) {
    throw error instanceof GoalRefusal ? FAILURES[error.reason]() : error;
  }
}
