// Fourteen's tokens against the design's token file (fourteen-source.ts, "Fourteen" 2.0.0): key
// colours pinned in light and dark exactly as the file writes them, every shared role filled from
// the file (by name, or by meaning where the file has no such role), the app's own roles beside
// them, and the radius, spacing and shadow steps. It lives under src/styles/tokens/ because it
// writes the design's colours out: the only folder where a colour literal may be written (D-TOKENS).

import { describe, expect, it } from 'vitest';

import { FOURTEEN_ROLES, LOOK_IDS } from '..';
import { LIGHT_GROUNDS, LIGHT_SUCCESS } from '../depth-source';
import {
  FILE_COLOURS,
  FILLED_BY_MEANING,
  FOURTEEN_RADII,
  FOURTEEN_SHADOWS,
  FOURTEEN_SPACING,
  LOOK_COLOURS,
} from '../fourteen';
import { FOURTEEN_DARK_SOURCE, FOURTEEN_LIGHT_SOURCE } from '../fourteen-source';
import { STUDIO_LIGHT_SOURCE } from '../studio-source';

const HEX6 = /^#[0-9A-F]{6}$/;
const HEX8 = /^#[0-9A-F]{8}$/;

/** A handful of the design file's values, written out here as the file gives them. */
const DESIGN_LIGHT = {
  background: '#F2F2F0',
  foreground: '#0B0B0C',
  card: '#FFFFFF',
  primary: '#0B0B0C',
  mutedForeground: '#5C5C61',
  accent: '#E8500F',
  destructive: '#A3201A',
  success: '#B8400C',
  border: '#E3E3E0',
  ring: '#E8500F',
} as const;
const DESIGN_DARK = {
  background: '#0A0A0B',
  foreground: '#F5F5F3',
  card: '#17171A',
  primary: '#F5F5F3',
  mutedForeground: '#A3A3A9',
  accent: '#FF5F1F',
  destructive: '#FF7B70',
  success: '#FF8A55',
  border: '#2B2B30',
  ring: '#FF5F1F',
} as const;

describe("Fourteen's colours against the design file", () => {
  it.each([
    ['light', DESIGN_LIGHT],
    ['dark', DESIGN_DARK],
  ] as const)("%s: the key colours are the file's, exactly", (scheme, design) => {
    for (const [role, hex] of Object.entries(design)) {
      expect(FILE_COLOURS.classic[scheme][role as keyof typeof design], role).toBe(hex);
    }
  });

  it('fills every shared role, in both schemes, as #RRGGBB or #RRGGBBAA', () => {
    const roles = Object.keys(STUDIO_LIGHT_SOURCE).length;
    for (const scheme of ['light', 'dark'] as const) {
      const colours = FILE_COLOURS.classic[scheme];
      expect(Object.keys(colours)).toHaveLength(roles);
      for (const [role, hex] of Object.entries(colours)) {
        expect(HEX6.test(hex) || HEX8.test(hex), `${scheme} ${role} ${hex}`).toBe(true);
      }
    }
  });

  it('takes every colour from the file: a role it names by name, the rest by meaning', () => {
    for (const [scheme, source] of [
      ['light', FOURTEEN_LIGHT_SOURCE],
      ['dark', FOURTEEN_DARK_SOURCE],
    ] as const) {
      const values = new Set(Object.values(source));
      for (const [role, hex] of Object.entries(FILE_COLOURS.classic[scheme])) {
        expect(values.has(hex), `${scheme} ${role}`).toBe(true);
      }
      for (const [role, fill] of Object.entries(FILLED_BY_MEANING)) {
        expect(FILE_COLOURS.classic[scheme][role as keyof typeof FILLED_BY_MEANING]).toBe(
          source[fill.from],
        );
        expect(fill.why.length).toBeGreaterThan(0);
      }
    }
  });

  it("keeps the file's own roles beside the shared ones (rule 1.2)", () => {
    expect(FOURTEEN_ROLES.light.accentSubtle).toBe('#FFF0E8');
    expect(FOURTEEN_ROLES.light.scrim).toBe('#0B0B0C80');
    expect(FOURTEEN_ROLES.dark.scrim).toBe('#000000A6');
    expect(FOURTEEN_ROLES.dark.dotLit).toBe(DESIGN_DARK.accent);
  });
});

describe("the depth design's light grounds (PRD-008)", () => {
  it('lay over the file’s page, card and success ink in the light, and nothing else anywhere', () => {
    for (const look of LOOK_IDS) {
      expect(LOOK_COLOURS[look].dark).toEqual(FILE_COLOURS[look].dark);
      const { light } = LOOK_COLOURS[look];
      const file = FILE_COLOURS[look].light;
      const moved = (Object.keys(light) as (keyof typeof light)[]).filter(
        (role) => light[role] !== file[role],
      );
      const { page, card } = LIGHT_GROUNDS[look];
      expect(moved).toEqual(expect.arrayContaining(['background', 'card', 'success']));
      for (const role of moved) {
        expect([page, card, LIGHT_SUCCESS], `${look} ${role}`).toContain(light[role]);
      }
    }
  });
});

describe('radii, spacing and shadows', () => {
  it("names the file's radius steps", () => {
    expect(FOURTEEN_RADII).toEqual({
      tag: 4,
      chip: 8,
      segment: 12,
      control: 16,
      panel: 20,
      card: 24,
      sheet: 32,
      pill: 9999,
      full: 9999,
    });
  });

  it("has the file's spacing steps, space1 4 to space10 56", () => {
    expect(Object.values(FOURTEEN_SPACING)).toEqual([4, 8, 12, 16, 20, 24, 32, 40, 48, 56]);
  });

  it("draws the file's shadows: light's in the near-black ink, none for dark's xs and sm", () => {
    expect(FOURTEEN_SHADOWS.light.hairline).toEqual([
      { offsetX: 0, offsetY: 1, blurRadius: 1, color: '#0B0B0C0A' },
    ]);
    expect(FOURTEEN_SHADOWS.light.card).toHaveLength(2);
    expect(FOURTEEN_SHADOWS.dark.hairline).toEqual([]);
    expect(FOURTEEN_SHADOWS.dark.card).toEqual([]);
    expect(FOURTEEN_SHADOWS.dark.toast).toEqual([
      { offsetX: 0, offsetY: 12, blurRadius: 32, color: '#00000099' },
    ]);
    for (const scheme of ['light', 'dark'] as const) {
      for (const layers of Object.values(FOURTEEN_SHADOWS[scheme])) {
        for (const layer of layers) expect(layer.color).toMatch(HEX8);
      }
    }
  });
});
