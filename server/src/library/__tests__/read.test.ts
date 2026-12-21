// What the library takes from an exercise of the copy (read.ts), and what it leaves out.

import { describe, expect, it } from 'vitest';

import { english, image, LICENCES } from '../../moves/__tests__/fake-wger.js';
import { libraryMoveOf, LABELS_MAX } from '../read.js';
import { BASE, libraryExercise, pictureUuid } from './fake-copy.js';

const NAMES = new Map(LICENCES.map((one) => [one.id, one.short_name]));
const under = (path: string): URL => new URL(`${BASE}${path}`);
const read = (over: Readonly<Record<string, unknown>> = {}) => libraryMoveOf(libraryExercise(9, over), NAMES, under);
const withImages = (...images: readonly unknown[]) => read({ images })?.picture ?? null;

describe('a move of the library', () => {
  it('is its English name, muscles, kit, steps and picture, each with its credit', () => {
    expect(read()).toEqual({
      id: 9,
      name: 'Move 9',
      key: 'move 9',
      muscles: ['Hamstrings'],
      also: ['Glutes'],
      kit: ['Kettlebell'],
      words: { author: 'A Writer', licence: 'CC-BY-SA 3' },
      steps: ['Hold it at your chest.', 'Sit down between your knees.', 'Stand up.'],
      picture: { uuid: pictureUuid(9), address: '/media/exercise-images/9/one.400.png', author: 'Everkinetic', licence: 'CC-BY-SA 4' },
      source: `${BASE}/en/exercise/9/view`,
    });
  });

  it('names a muscle in English when wger has it, else by its own name, and each muscle once', () => {
    const muscles = [
      { name: 'Biceps brachii', name_en: '' },
      { name: 'Biceps brachii', name_en: null },
      { name: 'Rectus abdominis', name_en: 'Abs' },
    ];
    const move = read({ muscles, muscles_secondary: [{ name: 'Rectus abdominis', name_en: 'Abs' }, { name: 'x', name_en: 'Calves' }] });
    expect([move?.muscles, move?.also]).toEqual([['Biceps brachii', 'Abs'], ['Calves']]);
  });

  it('makes every name plain text, and keeps a name that is too long out of the list', () => {
    const equipment = [{ name: '<b>Bench</b> &amp; bar' }, { name: 'x'.repeat(61) }, { name: '  ' }];
    const move = read({ equipment, translations: [english({ name: '<script>x</script>Goblet  <i>squat</i>' })] });
    expect([move?.name, move?.key, move?.kit]).toEqual(['Goblet squat', 'goblet squat', ['Bench & bar']]);
    const many = Array.from({ length: LABELS_MAX + 3 }, (_, at) => ({ name: `Kit ${at}` }));
    expect(read({ equipment: many })?.kit).toHaveLength(LABELS_MAX);
  });

  it('keeps the move with no steps when its steps may not be used', () => {
    const move = read({ translations: [english({ name: 'Plank', description: '<p>See https://example.test</p>' })] });
    expect([move?.name, move?.steps]).toEqual(['Plank', null]);
  });

  it.each([
    ['no English', [{ ...english(), language: 1 }]],
    ['English under a licence not used', [english({ license: 9 })]],
    ['English under an unknown licence', [english({ license: 4242 })]],
    ['an empty name', [english({ name: '<b></b>' })]],
    ['a name over 100 characters', [english({ name: 'a'.repeat(101) })]],
    ['a name the book refuses', [english({ name: 'Calorie burner' })]],
  ])('is left out with %s', (_, translations) => {
    expect(read({ translations })).toBeNull();
  });

  it('is left out when it is not an exercise', () => {
    for (const value of [null, 'x', { id: 'x' }, { ...libraryExercise(9), images: 'none' }, { ...libraryExercise(0) }]) {
      expect(libraryMoveOf(value, NAMES, under)).toBeNull();
    }
  });
});

describe('its picture', () => {
  const at = (uuid: string, over: Readonly<Record<string, unknown>> = {}) =>
    image({ uuid, thumbnails: { medium: `${BASE}/media/${uuid}.400.png` }, ...over });
  const ONE = pictureUuid(1);
  const TWO = pictureUuid(2);

  it('is the main one, else the first wger does not mark as made by a model', () => {
    expect(withImages(at(ONE, { is_main: false }), at(TWO))?.uuid).toBe(TWO);
    expect(withImages(at(ONE, { is_main: false }), at(TWO, { is_main: false }))?.uuid).toBe(ONE);
    expect(withImages(at(ONE, { is_ai_generated: true }), at(TWO, { is_main: false }))?.uuid).toBe(TWO);
  });

  it.each([
    ['made by a model', { is_ai_generated: true }],
    ['under a licence not used', { license: 9 }],
    ['with no 400-pixel copy', { thumbnails: null }],
    ['on another host', { thumbnails: { medium: 'https://elsewhere.example.test/one.png' } }],
    ['on another port', { thumbnails: { medium: `${BASE}:8443/one.png` } }],
    ['with a sign-in in its address', { thumbnails: { medium: 'https://a:b@wger.example.test/one.png' } }],
    ['with an address too long', { thumbnails: { medium: `${BASE}/${'a'.repeat(600)}.png` } }],
    ['with no uuid', { uuid: 'one' }],
  ])('is none when the only one is %s', (_, over) => {
    expect(withImages(at(ONE, over))).toBeNull();
  });

  it('keeps a relative address on the copy as its path', () => {
    expect(withImages(at(ONE, { thumbnails: { medium: '/media/one.400.png?x=1' } }))?.address).toBe('/media/one.400.png?x=1');
    expect(withImages(at(ONE, { thumbnails: { medium: '//elsewhere.example.test/one.png' } }))).toBeNull();
  });
});
