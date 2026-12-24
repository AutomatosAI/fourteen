// What a second device does not have says so on an iPad (PRD-009 section 7): kilos, drinks and
// money kept, the person's own ticks, how far a programme has stepped up, a workout under way.

import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it, vi } from 'vitest';

vi.mock('../device', () => ({ deviceWord: () => 'iPad' }));

const { LAYOUT_COPY } = await import('../strings');
const { andHereOnly, onlyOnAPad } = await import('../here');
const { LIFTED_COPY } = await import('../../lifted/strings');
const { DRINKS_COPY } = await import('../../drinks/strings');
const { SHOPPING_COPY } = await import('../../dinners/strings');
const { PROGRAMME_COPY } = await import('../../programmes/strings');
const { WEIGHT_COPY } = await import('../../weight/strings');

const source = (path: string) => readFileSync(resolve(__dirname, '../..', path), 'utf8');

describe('“On this iPad only” (T8)', () => {
  it('is said in those words', () => {
    expect(LAYOUT_COPY.hereOnly).toBe('On this iPad only');
    expect(onlyOnAPad()).toBe(' only');
    expect(andHereOnly('.')).toBe('. On this iPad only.');
  });

  it('follows last time’s kilos, which otherwise say nothing of it', () => {
    expect(LIFTED_COPY.lastTime('20 kg')).toBe('Last time: 20 kg. On this iPad only.');
    expect(LIFTED_COPY.tryMore('20 kg', '22.5 kg')).toBe(
      'Last time: 20 kg, every rep. Try 22.5 kg if it felt easy. On this iPad only.',
    );
  });

  it('is in the words each private thing already had', () => {
    expect(LIFTED_COPY.helper).toContain('on this iPad only');
    expect(DRINKS_COPY.saved).toBe('Saved on this iPad only.');
    expect(WEIGHT_COPY.saved).toBe('Kept on this iPad only.');
    expect(SHOPPING_COPY.hint).toBe('Ticks stay on this iPad only.');
    expect(PROGRAMME_COPY.onThisPhone).toContain('on this iPad only');
  });

  it('is under the tiles and the card that show what is kept here', () => {
    for (const path of ['drinks/DrinksTile.tsx', 'weight/WeightTile.tsx']) {
      expect(source(path), path).toContain('<HereOnly />');
    }
    expect(source('workouts/CarryOnCard.tsx')).toContain('<HereOnly />');
  });
});
