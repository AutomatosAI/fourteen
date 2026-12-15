// The six recipes that come with the app (PRD-002 US-205): ordinary British and Irish home
// cooking, quick, high in protein and vegetables, among them a vegetarian one, a one-tray one and
// a good alcohol-free drink. Each is held to the contract's recipe schema by a test
// (__tests__/starters.test.ts), passed by the safety gate, and free of calories and body talk
// (R9). Data only.

import type { Ingredient, Recipe } from '../content';

export type StarterRecipe = Readonly<{ id: string; content: Recipe }>;

const needs = (item: string, amount: string | null = null): Ingredient => ({ item, amount });

const TRAY_BAKE: Recipe = {
  kind: 'recipe',
  title: 'Chicken and chickpea tray bake',
  minutes: 45,
  serves: 4,
  ingredients: [
    needs('chicken thighs, skin on', '8'),
    needs('tins of chickpeas, drained', '2'),
    needs('red onions, in wedges', '2'),
    needs('peppers, in chunks', '2'),
    needs('cherry tomatoes', '250 g'),
    needs('olive oil', '2 tbsp'),
    needs('smoked paprika', '2 tsp'),
    needs('garlic cloves, crushed', '3'),
    needs('lemon', '1'),
    needs('spinach', '2 big handfuls'),
    needs('salt and pepper'),
  ],
  steps: [
    'Heat the oven to 200°C (180°C fan).',
    'Put the chickpeas, onions, peppers and tomatoes in a big roasting tin.',
    'Mix the oil, paprika, garlic and the lemon’s juice, and toss everything in it.',
    'Sit the chicken on top, skin up, and season well.',
    'Roast for 35 to 40 minutes, until the chicken is cooked through with no pink inside.',
    'Stir the spinach through the hot chickpeas until it wilts, and serve.',
  ],
  note: 'One tin to wash. Thighs stay juicy; breasts work too, cut the time by ten minutes.',
};

const SALMON_GREENS: Recipe = {
  kind: 'recipe',
  title: 'Salmon, greens and new potatoes',
  minutes: 25,
  serves: 2,
  ingredients: [
    needs('salmon fillets', '2'),
    needs('new potatoes, halved', '400 g'),
    needs('tenderstem broccoli', '200 g'),
    needs('frozen peas', '150 g'),
    needs('butter', '1 knob'),
    needs('lemon', '1'),
    needs('fresh dill or parsley, chopped', '1 small bunch'),
    needs('natural yoghurt', '4 tbsp'),
    needs('salt and pepper'),
  ],
  steps: [
    'Boil the potatoes in salted water for 15 minutes, until tender.',
    'Meanwhile, season the salmon and cook it skin down in a hot non-stick pan for 4 minutes.',
    'Turn it, add the butter and cook for 2 to 3 minutes more, until it flakes.',
    'Add the broccoli and peas to the potatoes for their last 4 minutes, then drain.',
    'Mix the yoghurt with half the herbs, a squeeze of lemon and a pinch of salt.',
    'Serve the salmon on the potatoes and greens, with the yoghurt and the rest of the herbs.',
  ],
  note: null,
};

const DAL: Recipe = {
  kind: 'recipe',
  title: 'Red lentil and vegetable dal',
  minutes: 35,
  serves: 4,
  ingredients: [
    needs('red lentils, rinsed', '300 g'),
    needs('onion, chopped', '1'),
    needs('carrots, diced', '2'),
    needs('garlic cloves, crushed', '3'),
    needs('fresh ginger, grated', '1 thumb'),
    needs('curry powder', '2 tbsp'),
    needs('tin of chopped tomatoes', '1'),
    needs('vegetable stock', '900 ml'),
    needs('spinach or kale', '2 big handfuls'),
    needs('vegetable oil', '1 tbsp'),
    needs('natural yoghurt and rice, to serve'),
  ],
  steps: [
    'Soften the onion and carrots in the oil over a medium heat for 5 minutes.',
    'Add the garlic, ginger and curry powder and stir for a minute.',
    'Add the lentils, tomatoes and stock and bring to the boil.',
    'Simmer for 20 minutes, stirring now and then, until the lentils have broken down.',
    'Stir in the greens until they wilt, and season to taste.',
    'Serve with rice and a spoon of yoghurt.',
  ],
  note: 'Vegetarian. Keeps for three days in the fridge and freezes well.',
};

const BOLOGNESE: Recipe = {
  kind: 'recipe',
  title: 'Turkey and vegetable bolognese',
  minutes: 30,
  serves: 4,
  ingredients: [
    needs('turkey mince', '500 g'),
    needs('onion, chopped', '1'),
    needs('carrot, grated', '1'),
    needs('courgette, grated', '1'),
    needs('mushrooms, sliced', '200 g'),
    needs('garlic cloves, crushed', '2'),
    needs('tins of chopped tomatoes', '2'),
    needs('tomato purée', '1 tbsp'),
    needs('dried oregano', '1 tsp'),
    needs('olive oil', '1 tbsp'),
    needs('wholewheat spaghetti', '300 g'),
    needs('parmesan, to serve'),
  ],
  steps: [
    'Brown the mince in the oil in a big pan over a high heat, breaking it up.',
    'Add the onion, carrot, courgette, mushrooms and garlic and cook for 5 minutes.',
    'Stir in the tomatoes, purée and oregano, and simmer for 15 minutes.',
    'Meanwhile, cook the spaghetti as the packet says.',
    'Season the sauce, toss it through the drained spaghetti and serve with parmesan.',
  ],
  note: 'The grated veg disappears into the sauce. Beef mince works just as well.',
};

const OMELETTE: Recipe = {
  kind: 'recipe',
  title: 'Cheese, spinach and bean omelette',
  minutes: 15,
  serves: 1,
  ingredients: [
    needs('eggs', '3'),
    needs('cheddar, grated', '30 g'),
    needs('spinach', '1 handful'),
    needs('cherry tomatoes, halved', '6'),
    needs('baked beans, warmed', '½ tin'),
    needs('butter or oil', '1 small knob'),
    needs('wholemeal toast, to serve', '1 slice'),
  ],
  steps: [
    'Beat the eggs with a pinch of salt and pepper.',
    'Heat the butter in a small non-stick pan and wilt the spinach for a minute.',
    'Pour in the eggs and cook gently, pulling the edges in, until nearly set.',
    'Scatter over the cheese and tomatoes, fold it in half and slide it onto a plate.',
    'Serve with the warm beans and the toast.',
  ],
  note: 'Vegetarian. A good one after a morning session.',
};

const GINGER_FIZZ: Recipe = {
  kind: 'recipe',
  title: 'Ginger and lime fizz',
  minutes: 5,
  serves: 1,
  ingredients: [
    needs('fresh ginger, sliced thin', '1 thumb'),
    needs('lime', '1'),
    needs('honey or maple syrup', '1 tsp'),
    needs('fresh mint', '1 sprig'),
    needs('sparkling water, cold', '250 ml'),
    needs('ice'),
  ],
  steps: [
    'Bruise the ginger and mint in the bottom of a tall glass with the back of a spoon.',
    'Squeeze in the lime and stir in the honey until it dissolves.',
    'Fill the glass with ice and top up with the sparkling water.',
    'Stir once and finish with a wedge of lime.',
  ],
  note: 'No alcohol in it. Make a jug for the table: one thumb of ginger and one lime a glass.',
};

export const STARTER_RECIPES: readonly StarterRecipe[] = Object.freeze([
  { id: 'app-tray-bake', content: TRAY_BAKE },
  { id: 'app-salmon-greens', content: SALMON_GREENS },
  { id: 'app-dal', content: DAL },
  { id: 'app-bolognese', content: BOLOGNESE },
  { id: 'app-omelette', content: OMELETTE },
  { id: 'app-ginger-fizz', content: GINGER_FIZZ },
]);
