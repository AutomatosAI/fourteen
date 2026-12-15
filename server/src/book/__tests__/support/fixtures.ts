// A workout and a recipe as the contract shows them, for the tests.

export const WORKOUT = Object.freeze({
  kind: 'workout',
  title: 'Twenty-minute legs',
  minutes: 20,
  kit: ['mat'],
  parts: [
    { part: 'warm_up', rounds: 1, moves: [{ name: 'March on the spot', reps: null, seconds: 60, rest: 0, note: null }] },
    { part: 'main', rounds: 3, moves: [{ name: 'Squats', reps: 12, seconds: null, rest: 30, note: 'Knees over toes.' }] },
  ],
});

export const RECIPE = Object.freeze({
  kind: 'recipe',
  title: 'Chicken and chickpea tray bake',
  minutes: 45,
  serves: 4,
  ingredients: [{ item: 'chicken thighs', amount: '8' }, { item: 'chickpeas', amount: null }],
  steps: ['Heat the oven to 200°C.', 'Roast for 35 minutes.'],
  note: null,
});
