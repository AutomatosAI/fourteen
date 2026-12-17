// A week of Chef's dinners as the server answers it (docs/api.md, Chef's dinners), for the tests.

import { RECIPE } from '../../book/__tests__/fixtures';
import type { Recipe } from '../../book/content';
import type { DinnerChoices } from '../ask';
import type { Dinners } from '../content';

/** Monday 18 January 2027, and the next one. */
export const MONDAY = '2027-01-18';
export const NEXT_MONDAY = '2027-01-25';

export const TRAY_BAKE: Recipe = Object.freeze({
  kind: 'recipe',
  title: 'Chicken and chickpea tray bake',
  minutes: 45,
  serves: 4,
  ingredients: [{ item: 'chicken thighs', amount: '8' }],
  steps: ['Heat the oven to 200°C.', 'Roast for 40 minutes.'],
  note: null,
});

export const DINNERS: Dinners = Object.freeze({
  kind: 'dinners',
  nights: [
    { day: 'mon', recipe: TRAY_BAKE, leftoversFrom: null },
    { day: 'tue', recipe: RECIPE as Recipe, leftoversFrom: 'mon' },
    { day: 'thu', recipe: RECIPE as Recipe, leftoversFrom: null },
  ],
  shopping: [
    { aisle: 'meat_and_fish', items: [{ item: 'chicken thighs', amount: '8' }] },
    {
      aisle: 'veg_and_fruit',
      items: [
        { item: 'red onions', amount: '2' },
        { item: 'lemons', amount: null },
      ],
    },
  ],
} satisfies Dinners);

export const CHOICES: DinnerChoices = Object.freeze({
  nights: 3,
  serves: 2,
  minutes: 45,
  have: 'Rice',
  avoid: '',
  leftovers: true,
});
