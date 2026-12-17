// The goal of docs/api.md's example, and a usual week with figures that could come from nowhere
// else: 37 drinks at 6.85 each.

import type { UsualWeek } from '../../drinks/drinks';
import type { Goal } from '../schemas';

export const GOAL: Goal = {
  title: 'Porto trip',
  currency: '€',
  target: 500,
  total: 230,
  adding: 4,
};

export const USUAL: UsualWeek = { perWeek: 37, cost: 6.85, currency: '€' };
