// The four looks (looks.ts): Classic exactly as it was before the looks came (the tokens, the
// thread's paint, the shadows and the design file's roles, byte for byte against
// classic-before-looks.json, written from the code before this change), and each Classic meaning
// role the colour its screen painted then; each coloured look filling every one of the design
// file's names from its palette or, where the palette has none, from Classic; its adjusted colours
// listed with what was drawn; six distinct initials fills; and one object per look and scheme.

import { describe, expect, it } from 'vitest';

import { accentInk } from '../../../ui/accent';
import { DEFAULT_LOOK, LOOK_IDS, LOOK_ROLES, tokensFor } from '..';
import { FILE_COLOURS, FOURTEEN_COLOURS, FOURTEEN_SHADOWS } from '../fourteen';
import { AVATAR_ROLES, CLEAR } from '../fourteen-roles';
import {
  FOURTEEN_DARK_SOURCE,
  FOURTEEN_LIGHT_SOURCE,
  type FourteenSourceName,
} from '../fourteen-source';
import { LATE_LICENCE_ADJUSTED } from '../look-late-licence';
import { NIGHT_MATCH_ADJUSTED } from '../look-night-match';
import { FROM_CLASSIC, fillOf } from '../look-palette';
import { RACING_GREEN_ADJUSTED } from '../look-racing-green';
import { FILE_SOURCES, LOOK_PALETTES } from '../looks';
import before from './classic-before-looks.json';

const SCHEMES = ['light', 'dark'] as const;
const COLOURED = ['night-match', 'racing-green', 'late-licence'] as const;
const CLASSIC_SOURCE = { light: FOURTEEN_LIGHT_SOURCE, dark: FOURTEEN_DARK_SOURCE } as const;
const HEX = /^#[0-9A-F]{6}([0-9A-F]{2})?$/;
const FILE_ROLES = Object.keys(before.light.roles) as (keyof typeof before.light.roles)[];

describe('the looks', () => {
  it('are Night match, Racing green, Late licence and Classic, Night match first and the default', () => {
    expect(LOOK_IDS).toEqual(['night-match', 'racing-green', 'late-licence', 'classic']);
    expect(DEFAULT_LOOK).toBe('night-match');
  });

  it('give one frozen object per look and scheme, so memoised styles hold', () => {
    for (const look of LOOK_IDS) {
      for (const scheme of SCHEMES) {
        const tokens = tokensFor(look, scheme);
        expect(tokensFor(look, scheme)).toBe(tokens);
        expect(tokens.look).toBe(look);
        expect(tokens.scheme).toBe(scheme);
        expect(tokens.style).toBe('fourteen');
        expect(Object.isFrozen(tokens.colours)).toBe(true);
        expect(Object.isFrozen(LOOK_ROLES[look][scheme])).toBe(true);
      }
    }
  });

  it("keep the file's shadows, radii and spacing in every look: only the colours change", () => {
    for (const look of LOOK_IDS) {
      for (const scheme of SCHEMES) {
        const tokens = tokensFor(look, scheme);
        expect(tokens.shadows).toBe(FOURTEEN_SHADOWS[scheme]);
        expect(tokens.radii).toBe(tokensFor('classic', scheme).radii);
        expect(tokens.spacing).toBe(tokensFor('classic', scheme).spacing);
      }
    }
  });
});

describe('Classic', () => {
  it.each(SCHEMES)('%s is byte for byte what the app painted before the looks', (scheme) => {
    const tokens = tokensFor('classic', scheme);
    const roles = LOOK_ROLES.classic[scheme];
    expect(tokens.colours).toBe(FOURTEEN_COLOURS[scheme]);
    // the file's own colours; the light page and card over them are the depth design's (PRD-008)
    expect(JSON.stringify(FILE_COLOURS.classic[scheme])).toBe(
      JSON.stringify(before[scheme].colours),
    );
    expect(JSON.stringify(tokens.thread)).toBe(JSON.stringify(before[scheme].thread));
    expect(JSON.stringify(tokens.shadows)).toBe(JSON.stringify(before[scheme].shadows));
    expect(tokens.radii).toEqual(before[scheme].radii);
    expect(tokens.spacing).toEqual(before[scheme].spacing);
    for (const role of FILE_ROLES) expect(roles[role], role).toBe(before[scheme].roles[role]);
  });

  it.each(SCHEMES)('%s: each meaning is the colour its screen painted before', (scheme) => {
    const { colours, thread } = tokensFor('classic', scheme);
    const roles = LOOK_ROLES.classic[scheme];
    expect(roles.dry).toBe(colours.foreground);
    expect(roles.dryForeground).toBe(colours.primaryForeground);
    // Yes was the primary button: the dry fill is that fill
    expect(roles.dry).toBe(colours.primary);
    expect(roles.session).toBe(colours.accent);
    expect(roles.crown).toBe(colours.accent);
    expect([roles.coachAuto, roles.coachTrainer, roles.coachChef]).toEqual([
      colours.foreground,
      colours.foreground,
      colours.foreground,
    ]);
    expect(roles.weekCard).toBe(colours.card);
    expect(roles.yourRow).toBe(CLEAR);
    expect(roles.mine).toBe(thread.userFill);
    expect(roles.mineForeground).toBe(colours.foreground);
    expect(roles.mineQuiet).toBe(colours.mutedForeground);
    expect(roles.selectedTab).toBe(accentInk(colours));
  });
});

describe('the coloured looks', () => {
  it.each(COLOURED)("%s fills every one of the file's names, by meaning", (look) => {
    for (const scheme of SCHEMES) {
      const source = FILE_SOURCES[look][scheme];
      const palette = LOOK_PALETTES[look][scheme];
      const names = Object.keys(CLASSIC_SOURCE[scheme]) as FourteenSourceName[];
      expect(Object.keys(source).sort()).toEqual([...names].sort());
      for (const name of names) {
        const fill = fillOf(name, scheme);
        const want = fill.from === 'classic' ? CLASSIC_SOURCE[scheme][name] : palette[fill.role];
        expect(source[name], `${look} ${scheme} ${name}`).toBe(want);
        expect(source[name]).toMatch(HEX);
      }
    }
  });

  it("takes from Classic only what the palette has no colour for: a state's colours and the scrim", () => {
    expect([...FROM_CLASSIC].sort()).toEqual(
      ['destructive', 'scrim', 'success', 'warning', 'warning-subtle'].sort(),
    );
  });

  it.each(COLOURED)('%s: Yes is the dry colour, as the drawing writes it', (look) => {
    for (const scheme of SCHEMES) {
      const palette = LOOK_PALETTES[look][scheme];
      expect(palette.yes).toBe(palette.dry);
      expect(LOOK_ROLES[look][scheme].dryForeground).toBe(palette.onYes);
    }
  });

  it.each(COLOURED)('%s gives six people six different fills', (look) => {
    for (const scheme of SCHEMES) {
      const roles = LOOK_ROLES[look][scheme];
      expect(new Set(AVATAR_ROLES.map((role) => roles[role])).size).toBe(6);
    }
  });

  it.each([
    ['night-match', NIGHT_MATCH_ADJUSTED],
    ['racing-green', RACING_GREEN_ADJUSTED],
    ['late-licence', LATE_LICENCE_ADJUSTED],
  ] as const)('%s lists each colour moved from the drawing, with why', (look, adjusted) => {
    for (const each of adjusted) {
      expect(each.now).not.toBe(each.drawn);
      expect(each.why.length).toBeGreaterThan(0);
      expect(LOOK_PALETTES[look][each.scheme][each.role]).toBe(each.now);
    }
  });
});
