// A recipe's figure on the phone (PRD-005 US-507): which recipes ask for one, what is sent, how the
// answer is read, the line's words, the switch kept on the phone, and where the line is drawn.

import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import { LICENCES_COPY } from '../../about/strings';
import { RecipeSchema, type Recipe } from '../../book/content';
import { STARTER_RECIPES } from '../../book/starters/recipes';
import { readKept, writeKept, type KeptStore } from '../../lib/kept';
import { fakeServer } from '../../onboarding/__tests__/fake-server';
import { askFigure } from '../api';
import { figureAskOf, figureKeyOf, FOODS_MOST } from '../figures';
import { FigureAnswerSchema } from '../schemas';
import { FIGURES_COPY } from '../strings';
import { FIGURES_ON, SHOW_FIGURES_STORAGE_KEY, ShowFiguresSchema } from '../switch';

const SRC = join(__dirname, '..', '..');
const source = (path: string): string => readFileSync(join(SRC, path), 'utf8');

const CHICKEN = { id: 12345, grams: 800 };
const LENTILS = { id: 678, grams: 300 };

const recipe = (ingredients: readonly unknown[]): Recipe =>
  RecipeSchema.parse({
    kind: 'recipe',
    title: 'Tray bake',
    minutes: 45,
    serves: 4,
    ingredients,
    steps: ['Roast it.'],
    note: null,
  });

describe('which recipes ask for a figure', () => {
  it('one whose every ingredient with an amount has its food, the foods in its own order', () => {
    const tray = recipe([
      { item: 'chicken thighs', amount: '8', food: CHICKEN },
      { item: 'salt and pepper', amount: null },
      { item: 'lentils', amount: '300 g', food: LENTILS },
    ]);
    expect(figureAskOf(tray)).toEqual({ serves: 4, foods: [CHICKEN, LENTILS] });
  });

  it('none with one amount lacking a food, or with no food at all', () => {
    expect(
      figureAskOf(
        recipe([
          { item: 'chicken thighs', amount: '8', food: CHICKEN },
          { item: 'lentils', amount: '300 g' },
        ]),
      ),
    ).toBeNull();
    expect(figureAskOf(recipe([{ item: 'lentils', amount: '300 g', food: null }]))).toBeNull();
    expect(figureAskOf(recipe([{ item: 'salt', amount: null }]))).toBeNull();
  });

  it('one from every starter, which carry their foods', () => {
    for (const starter of STARTER_RECIPES) {
      const ask = figureAskOf(starter.content);
      expect(ask, starter.id).not.toBeNull();
      expect(ask?.serves).toBe(starter.content.serves);
      expect(ask?.foods.length).toBe(
        starter.content.ingredients.filter((one) => one.amount !== null).length,
      );
    }
  });

  it('is the same key for the same recipe, and another for other foods or portions', () => {
    const one = figureAskOf(recipe([{ item: 'lentils', amount: '300 g', food: LENTILS }]));
    expect(one).not.toBeNull();
    if (one === null) return;
    expect(figureKeyOf(one)).toEqual(['4', '678:300']);
    expect(figureKeyOf({ ...one, serves: 2 })).not.toEqual(figureKeyOf(one));
    expect(FOODS_MOST).toBe(25);
  });
});

describe('a recipe’s food in the schema (PRD-005 US-505)', () => {
  it('reads a recipe kept before foods existed, or from an older server, as it was', () => {
    const old = recipe([{ item: 'lentils', amount: '300 g' }]);
    expect(old.ingredients[0]).toEqual({ item: 'lentils', amount: '300 g' });
    expect(JSON.stringify(old)).not.toContain('food');
  });

  it('drops a food that does not fit, never the recipe', () => {
    for (const food of [{ id: 0, grams: 10 }, { id: 1, grams: 5001 }, { id: 1, grams: 2.5 }, 'x']) {
      const read = recipe([{ item: 'lentils', amount: '300 g', food }]);
      expect(read.ingredients[0]?.food).toBeUndefined();
      expect(JSON.stringify(read)).not.toContain('food');
    }
  });
});

describe('the call', () => {
  it('sends the portions and the foods’ numbers and grams, and nothing else', async () => {
    const server = fakeServer({
      'POST /v1/recipe-figures': { status: 200, body: { figure: { kcal: 520, protein: 38 } } },
    });
    expect(await askFigure(server.client, { serves: 2, foods: [CHICKEN] })).toEqual({
      kcal: 520,
      protein: 38,
    });
    expect(server.bodies()).toEqual([{ serves: 2, foods: [CHICKEN] }]);
  });

  it('reads null as no figure, and anything else as a broken answer', () => {
    expect(FigureAnswerSchema.parse({ figure: null })).toEqual({ figure: null });
    for (const figure of [{ kcal: -10, protein: 1 }, { kcal: 1.5, protein: 1 }, { kcal: '520' }]) {
      expect(FigureAnswerSchema.safeParse({ figure }).success).toBe(false);
    }
  });

  it('fails on a server that has no such route, for the screen to say nothing about', async () => {
    await expect(
      askFigure(fakeServer({}).client, { serves: 1, foods: [CHICKEN] }),
    ).rejects.toThrow();
  });
});

describe('the words', () => {
  it('say the figure a portion, and where the values come from', () => {
    expect(FIGURES_COPY.line(520, 38)).toBe('About 520 kcal · 38 g protein a portion');
    expect(FIGURES_COPY.line(1250, 7)).toBe('About 1,250 kcal · 7 g protein a portion');
    expect(FIGURES_COPY.credit).toBe('Food data: wger, Open Food Facts (ODbL)');
    expect(FIGURES_COPY.switchTitle).toBe('Show calories on recipes');
  });

  it('never speak of the person, a target, what they ate or a body', () => {
    const all = [FIGURES_COPY.line(520, 38), FIGURES_COPY.credit, FIGURES_COPY.switchDetail].join(
      ' ',
    );
    expect(all).not.toMatch(/\byou\b|target|goal|ate|eaten|weight|lose|slim|diet|burn|body|daily/i);
  });
});

describe('the switch, kept on the phone', () => {
  function store(): KeptStore & { held: Map<string, string> } {
    const held = new Map<string, string>();
    return {
      held,
      getItem: (key) => held.get(key) ?? null,
      setItem: (key, value) => void held.set(key, value),
      removeItem: (key) => void held.delete(key),
    };
  }

  it('is on until the person turns it off, and reads anything it cannot as on', () => {
    const phone = store();
    const read = () => readKept(phone, SHOW_FIGURES_STORAGE_KEY, ShowFiguresSchema, FIGURES_ON).on;
    expect(read()).toBe(true);
    writeKept(phone, SHOW_FIGURES_STORAGE_KEY, { on: false });
    expect(read()).toBe(false);
    phone.held.set(SHOW_FIGURES_STORAGE_KEY, '{"on":"no"}');
    expect(read()).toBe(true);
  });

  it('asks for no figure while off, and draws no line without one', () => {
    const hook = source('recipe-figures/use-figures.ts');
    expect(hook).toContain('enabled: shown && ask !== null');
    expect(hook).toContain('return shown && ask !== null ? (data ?? null) : null;');
    expect(source('recipe-figures/FigureLine.tsx')).toContain('if (figure === null) return null;');
  });
});

describe('where the line is', () => {
  it('is under every recipe’s title: a draft, the book, a dinner and a starter all lay it out here', () => {
    const view = source('book/ContentView.tsx');
    expect(view).toMatch(
      /function RecipeView[\s\S]*?<View[^>]*>\s*<FigureLine recipe=\{recipe\} \/>/,
    );
    for (const screen of [
      'book/AskScreen.tsx',
      'book/ItemScreen.tsx',
      'dinners/DinnerScreen.tsx',
    ]) {
      expect(source(screen)).toContain('<ContentView content=');
    }
  });

  it('credits wger and Open Food Facts in Settings → About → Licences', () => {
    expect(source('about/LicencesScreen.tsx')).toContain('title={LICENCES_COPY.foods}');
    for (const words of ['wger', 'Open Food Facts', 'ODbL', 'nothing about anyone']) {
      expect(LICENCES_COPY.foodsText).toContain(words);
    }
  });

  it('has its switch in Settings', () => {
    expect(source('settings/SettingsScreen.tsx')).toContain('<FiguresSection />');
  });

  it('paints with tokens only', () => {
    for (const file of ['FigureLine.tsx', 'FiguresSection.tsx']) {
      expect(source(`recipe-figures/${file}`)).not.toMatch(/#[0-9a-f]{3,8}\b|rgb\(|rgba\(/i);
    }
  });
});
