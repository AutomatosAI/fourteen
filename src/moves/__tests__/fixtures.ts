// The lookup's answer as the server sends it (docs/api.md, Pictures of the moves), for the tests.
// The moves and their makers are made up.

export const SA3 = Object.freeze({
  author: 'A Drawer',
  licence: 'CC-BY-SA 3',
  licenceUrl: 'https://creativecommons.org/licenses/by-sa/3.0/deed.en',
});
export const SA4 = Object.freeze({
  author: 'wger contributors',
  licence: 'CC-BY-SA 4',
  licenceUrl: 'https://creativecommons.org/licenses/by-sa/4.0/deed.en',
});
export const SOURCE = 'https://wger.de/en/exercise/1/view';

export const PICTURE = Object.freeze({ id: 'p-1', width: 400, height: 300 });
export const STEPS = Object.freeze(['Hold it at your chest.', 'Sit down between your knees.']);

export function answered(overrides: Readonly<Record<string, unknown>> = {}) {
  return {
    name: 'Goblet squat',
    picture: PICTURE,
    steps: STEPS,
    credit: { picture: SA3, steps: SA4, source: SOURCE },
    ...overrides,
  };
}
