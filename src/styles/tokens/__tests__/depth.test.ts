// A surface's depth (depth.ts, PRD-008), in every look, light and dark: a card and a key stand off the
// page with the light on their top edge, a well is cut into it, a held key and a pressed card sink,
// and the bar at the foot lifts with its shadow falling up. The light is straight above, so nothing
// is ever cast to a side. Every layer is a #RRGGBBAA colour in the look's own shade or glint, frozen.

import { describe, expect, it } from 'vitest';

import { LOOK_IDS, tokensFor } from '..';
import { depthOf, withAlpha } from '../depth';
import type { DepthLayer } from '../types';

const HEX8 = /^#[0-9A-F]{8}$/;
const SCHEMES = ['light', 'dark'] as const;
const EVERY = LOOK_IDS.flatMap((look) => SCHEMES.map((scheme) => tokensFor(look, scheme)));
const NAMED = EVERY.map((tokens) => [`${tokens.look} ${tokens.scheme}`, tokens] as const);

const outset = (layers: readonly DepthLayer[]) => layers.filter((each) => !each.inset);
const inset = (layers: readonly DepthLayer[]) => layers.filter((each) => each.inset);
/** How far a layer's shade reaches below the surface. */
const reach = (layers: readonly DepthLayer[]) =>
  Math.max(
    0,
    ...outset(layers).map((each) => each.offsetY + each.blurRadius + each.spreadDistance),
  );

describe('the light is straight above', () => {
  it.each(NAMED)('%s: a card and a key cast their shade down, the foot up', (_name, { depth }) => {
    for (const name of ['raised', 'key', 'knob'] as const) {
      expect(outset(depth[name]).length, name).toBeGreaterThan(0);
      expect(
        outset(depth[name]).every((each) => each.offsetY > 0),
        name,
      ).toBe(true);
    }
    expect(outset(depth.docked).length).toBeGreaterThan(0);
    expect(outset(depth.docked).every((each) => each.offsetY < 0)).toBe(true);
  });

  it.each(NAMED)('%s: nothing is cast to a side', (_name, { depth }) => {
    for (const layers of Object.values(depth)) {
      for (const layer of layers) expect(layer.offsetX).toBe(0);
    }
  });

  it.each(NAMED)('%s: a pressed card and a held key come down', (_name, { depth }) => {
    expect(reach(depth.raisedPressed)).toBeLessThan(reach(depth.raised));
    expect(reach(depth.keyHeld)).toBeLessThan(reach(depth.key));
  });

  it.each(NAMED)('%s: a well is dark inside its top edge', (_name, tokens) => {
    const shade = inset(tokens.depth.well).filter((each) =>
      each.color.startsWith(tokens.relief.shade.toUpperCase()),
    );
    expect(shade.length).toBeGreaterThan(0);
    expect(shade.every((each) => each.offsetY > 0)).toBe(true);
  });

  it.each(NAMED)("%s: only the look's own shade and glint are cast", (_name, tokens) => {
    const own = [tokens.relief.shade, tokens.relief.glint].map((each) => each.toUpperCase());
    for (const layers of Object.values(tokens.depth)) {
      expect(layers.length).toBeLessThanOrEqual(4);
      for (const layer of layers) expect(own).toContain(layer.color.slice(0, 7));
    }
  });
});

describe('every layer', () => {
  it('is a #RRGGBBAA colour, frozen, in every look and scheme', () => {
    for (const tokens of EVERY) {
      expect(Object.isFrozen(tokens.depth)).toBe(true);
      for (const layers of Object.values(tokens.depth)) {
        expect(Object.isFrozen(layers)).toBe(true);
        for (const layer of layers) {
          expect(layer.color).toMatch(HEX8);
          expect(Object.isFrozen(layer)).toBe(true);
        }
      }
    }
  });

  it('is built once: the same object for the same look and scheme', () => {
    for (const look of LOOK_IDS) {
      expect(tokensFor(look, 'dark').depth).toBe(tokensFor(look, 'dark').depth);
    }
  });

  it('is the depth its look and scheme ask for', () => {
    for (const { look, scheme, depth } of EVERY) expect(depth).toEqual(depthOf(look, scheme));
  });
});

describe('withAlpha', () => {
  it('writes a colour at an alpha as #RRGGBBAA, held to 0 to 1', () => {
    expect(withAlpha('#f3f6ff', 0.1)).toBe('#F3F6FF1A');
    expect(withAlpha('#000000', 0.5)).toBe('#00000080');
    expect(withAlpha('#FFFFFF80', 1)).toBe('#FFFFFFFF');
    expect(withAlpha('#000000', 2)).toBe('#000000FF');
    expect(withAlpha('#000000', -1)).toBe('#00000000');
  });
});
