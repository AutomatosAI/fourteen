// The moves library's answers as the server sends them (docs/api.md, The moves library), for the
// tests. The moves and their makers are made up.

import { PICTURE, SA3, SA4, SOURCE, STEPS } from '../../moves/__tests__/fixtures';

export const summary = (overrides: Readonly<Record<string, unknown>> = {}) => ({
  id: 3,
  name: 'Goblet squat',
  muscles: ['Quads'],
  kit: ['Kettlebell'],
  picture: true,
  ...overrides,
});

export function libraryMove(overrides: Readonly<Record<string, unknown>> = {}) {
  return {
    id: 3,
    name: 'Goblet squat',
    muscles: ['Quads'],
    also: ['Glutes'],
    kit: ['Kettlebell'],
    picture: PICTURE,
    steps: STEPS,
    credit: { picture: SA3, words: SA4, source: SOURCE },
    ...overrides,
  };
}
