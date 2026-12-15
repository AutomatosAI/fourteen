// docs/app-standard.md rule 10.4 for the app's own roles (tokens/fourteen-roles.ts), in every look
// and scheme: words in a role or on a role's fill at AA (4.5 to 1), the marks (a dry day, a
// session, a lit dot, the crown, today's ring, the count badge) at 3 to 1, an unlit dot seen at
// 1.3 to 1 and well under a lit one in a coloured look, and a dark look's page, card and raised
// fill apart by 1.2 to 1. The pairs are the app's settings
// (src/release/__tests__/settings/contrast.ts). Nothing is listed as known: a pair that fails is
// fixed in the look's colours, never excused here.

import { describe, expect, it } from 'vitest';

import { contrastRatio } from '../../core/web/lib/look-kit/contrast';
import {
  CONTRAST_PALETTES,
  DARK_STEP,
  DARK_STEPS,
  ROLE_MARKS,
  ROLE_TEXT_ON,
  UNLIT_DOT,
  UNLIT_ON,
  UNLIT_QUIETER,
  type Ground,
  type PaintName,
  type RolePairs,
} from '../../release/__tests__/settings/contrast';
import { MARK_CONTRAST } from '../../ui/accent';
import { TAB_BAR_CHROME, tabInk } from '../../ui/tab-bar';
import { tonePaint } from '../../ui/variants';
import { AA_TEXT, solidOver } from '../contrast';
import {
  LOOK_IDS,
  LOOK_ROLES,
  TEXT_ROLES,
  type FourteenRoleName,
  type FourteenRoles,
  type Tokens,
} from '../tokens';

const DECIMALS = 100;
const floor2 = (ratio: number) => Math.floor(ratio * DECIMALS) / DECIMALS;
const nameOf = (tokens: Tokens) => `${tokens.look} ${tokens.scheme}`;
const rolesOf = (tokens: Tokens): FourteenRoles => LOOK_ROLES[tokens.look][tokens.scheme];

function paintOf(tokens: Tokens, name: PaintName): string {
  const roles = rolesOf(tokens);
  return name in roles
    ? roles[name as FourteenRoleName]
    : tokens.colours[name as keyof Tokens['colours']];
}

/** A ground as drawn: the page under everything, then each layer over what is under it. */
function groundOf(tokens: Tokens, ground: Ground): string {
  const page = tokens.colours.background;
  if (typeof ground === 'string') return solidOver(paintOf(tokens, ground), page);
  const [top, under] = ground;
  return solidOver(paintOf(tokens, top), solidOver(paintOf(tokens, under), page));
}

const label = (ground: Ground) => (typeof ground === 'string' ? ground : ground.join(' over '));

function failures(pairs: RolePairs, least: number): readonly string[] {
  return CONTRAST_PALETTES.flatMap((tokens) =>
    pairs.flatMap(([ink, grounds]) =>
      grounds.flatMap((ground) => {
        const under = groundOf(tokens, ground);
        const ratio = contrastRatio(solidOver(paintOf(tokens, ink), under), under);
        return ratio >= least
          ? []
          : [`${nameOf(tokens)}: ${ink} on ${label(ground)} ${floor2(ratio)}`];
      }),
    ),
  );
}

describe("the app's own roles, in every look and scheme (rule 10.4)", () => {
  it('measures all eight palettes', () => {
    expect(CONTRAST_PALETTES).toHaveLength(LOOK_IDS.length * 2);
  });

  it("names no role the way the shape names a colour, so a pair's name is never in doubt", () => {
    const colours = new Set(Object.keys(CONTRAST_PALETTES[0]!.colours));
    for (const role of Object.keys(LOOK_ROLES.classic.light)) {
      expect(colours.has(role), role).toBe(false);
    }
  });

  it('words in a role, or on a role, read at AA', () => {
    expect(failures(ROLE_TEXT_ON, AA_TEXT)).toEqual([]);
  });

  it('measures every role words may be drawn in (Text ink)', () => {
    const measured = new Set(ROLE_TEXT_ON.map(([ink]) => ink));
    for (const role of TEXT_ROLES) expect(measured.has(role), role).toBe(true);
  });

  it('a dry day, a session, a lit dot, the crown, today and the count badge read at 3 to 1', () => {
    expect(failures(ROLE_MARKS, MARK_CONTRAST)).toEqual([]);
  });

  it('in a coloured look, today is the ink and the count badge the main colour (not the accent)', () => {
    const coloured = CONTRAST_PALETTES.filter((tokens) => tokens.look !== 'classic');
    for (const tokens of coloured) {
      const roles = rolesOf(tokens);
      expect(roles.today, nameOf(tokens)).toBe(tokens.colours.foreground);
      expect(roles.selectedTab, nameOf(tokens)).toBe(tokens.colours.primary);
      expect(roles.selectedTabForeground, nameOf(tokens)).toBe(tokens.colours.primaryForeground);
    }
  });

  it('an initial takes the main ink, so the Text default tone is right on every fill', () => {
    for (const tokens of CONTRAST_PALETTES) {
      expect(rolesOf(tokens).avatarForeground, nameOf(tokens)).toBe(tokens.colours.foreground);
    }
  });

  it("a coach's bubble is the agent fill, which its name is measured on", () => {
    for (const tokens of CONTRAST_PALETTES) {
      expect(tokens.thread.autoFill, nameOf(tokens)).toBe(tokens.colours.agent);
    }
  });

  it('the "You" chip on your own row reads at AA', () => {
    const bad = CONTRAST_PALETTES.flatMap((tokens) =>
      (['background', 'card'] as const).flatMap((under) => {
        const row = groundOf(tokens, ['yourRow', under]);
        const { backgroundColor, color } = tonePaint(tokens.colours, 'accent');
        const chip = solidOver(backgroundColor, row);
        const ratio = contrastRatio(solidOver(color, chip), chip);
        return ratio >= AA_TEXT ? [] : [`${nameOf(tokens)} over ${under} ${floor2(ratio)}`];
      }),
    );
    expect(bad).toEqual([]);
  });

  it('the selected tab and an idle one read at 3 to 1 on the bar', () => {
    const bad = CONTRAST_PALETTES.flatMap((tokens) =>
      [true, false].flatMap((selected) => {
        const bar = groundOf(tokens, TAB_BAR_CHROME.ground);
        const ink = tabInk(tokens.colours, selected, rolesOf(tokens).selectedTab);
        const ratio = contrastRatio(solidOver(ink, bar), bar);
        return ratio >= MARK_CONTRAST ? [] : [`${nameOf(tokens)} ${selected} ${floor2(ratio)}`];
      }),
    );
    expect(bad).toEqual([]);
  });
});

describe('an unlit dot, in every coloured look (Classic keeps the design file)', () => {
  const coloured = CONTRAST_PALETTES.filter((tokens) => tokens.look !== 'classic');

  it('is seen: 1.3 to 1 on the week card and on a card', () => {
    expect(
      failures([['dotUnlit', UNLIT_ON]], UNLIT_DOT).filter((f) => !f.startsWith('classic')),
    ).toEqual([]);
    expect(coloured).toHaveLength(6);
  });

  it('stays well under a lit dot on the week card', () => {
    const bad = coloured.flatMap((tokens) => {
      const card = groundOf(tokens, 'weekCard');
      const roles = rolesOf(tokens);
      const unlit = contrastRatio(roles.dotUnlit, card);
      const lit = contrastRatio(roles.dotLit, card);
      return lit >= unlit * UNLIT_QUIETER
        ? []
        : [`${nameOf(tokens)} lit ${floor2(lit)} unlit ${floor2(unlit)}`];
    });
    expect(bad).toEqual([]);
  });
});

describe("a dark look's grounds stand apart (1.2 to 1), but Classic's, which are the design's", () => {
  const darks = CONTRAST_PALETTES.filter(
    (tokens) => tokens.scheme === 'dark' && tokens.look !== 'classic',
  );

  it('covers the three coloured looks', () => {
    expect(darks.map((tokens) => tokens.look).sort()).toEqual(
      ['late-licence', 'night-match', 'racing-green'].sort(),
    );
  });

  it('page and card, and card and the raised fill, each differ by 1.2 to 1 or more', () => {
    const bad = darks.flatMap((tokens) =>
      DARK_STEPS.flatMap(([top, under]) => {
        const ratio = contrastRatio(groundOf(tokens, top), groundOf(tokens, under));
        return ratio >= DARK_STEP ? [] : [`${nameOf(tokens)}: ${top} on ${under} ${floor2(ratio)}`];
      }),
    );
    expect(bad).toEqual([]);
  });
});
