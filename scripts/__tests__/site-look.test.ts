// The website's look is the app's (PRD-009 US-911): its grounds, its raised keys, its wells and its
// lit lamps are written in server/site/css from the app's own values (src/styles/tokens). This holds
// the two together, so a look changed in the app fails here until the website says the same.

import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { describe, expect, it } from 'vitest';

import { contrastRatio } from '../../src/core/web/lib/look-kit/contrast';
import {
  RELIEF_SOURCE,
  SURFACE_LAYERS,
  type LayerSource,
} from '../../src/styles/tokens/depth-source';
import { LOOK_IDS, LOOK_SOURCES } from '../../src/styles/tokens/looks';
import type { ColourScheme, LookId } from '../../src/styles/tokens/types';

const css = (name: string): string =>
  readFileSync(resolve(__dirname, '../../server/site/css', name), 'utf8');
const sheets = ['base.css', 'depth.css'].map(css).join('\n');

/** The site's names for the app's looks and schemes. */
const SITE_LOOK: Readonly<Record<LookId, string>> = {
  'night-match': 'night',
  'racing-green': 'green',
  'late-licence': 'late',
  classic: 'classic',
};
const SITE_TONE: Readonly<Record<ColourScheme, string>> = { dark: 'night', light: 'day' };
const SCHEMES: readonly ColourScheme[] = ['light', 'dark'];

/** Every custom property the rules with exactly this selector set, the last one winning. */
function propertiesOf(selector: string): ReadonlyMap<string, string> {
  const rules = sheets.split('}').flatMap((rule) => {
    const [head = '', body = ''] = rule.split('{');
    return head.split('\n').at(-1)?.trim() === selector ? [body] : [];
  });
  const pairs = rules.join(';').matchAll(/(--[a-z-]+):([^;]+)/g);
  return new Map([...pairs].map(([, name = '', value = '']) => [name, value.trim()]));
}

function expected(look: LookId, scheme: ColourScheme): Readonly<Record<string, string>> {
  const colours = LOOK_SOURCES[look][scheme];
  const relief = RELIEF_SOURCE[look][scheme];
  return {
    '--page': colours.background,
    '--card': colours.card,
    '--raised': colours.secondary,
    '--line': colours.border,
    '--unlit': colours['dot-unlit'],
    '--ink': colours.foreground,
    '--quiet': colours['muted-foreground'],
    '--main': colours.primary,
    '--on-main': colours['primary-foreground'],
    '--main-held': relief.mainKeyHeld,
    '--key': relief.key,
    '--key-held': relief.keyHeld,
    '--well': relief.well,
    '--hole-top': relief.holeTop,
    '--edge': relief.edge,
    '--shade': relief.shade,
    '--glint': relief.glint,
    '--ses-top': relief.lit.session.top,
    '--ses-low': relief.lit.session.bottom,
    '--dry-top': relief.lit.dry.top,
    '--dry-low': relief.lit.dry.bottom,
    '--crown-top': relief.lit.crown.top,
    '--crown-low': relief.lit.crown.bottom,
  };
}

const px = (value: number): string => (value === 0 ? '0' : `${value}px`);

/** One of the app's shadow layers as the page writes it: the shade or the glint at its strength. */
function shadowOf([y, blur, spread, role, strength, inner]: LayerSource): string {
  const colour =
    strength === 1
      ? `var(--${role})`
      : `color-mix(in srgb,var(--${role}) ${Math.round(strength * 100)}%,transparent)`;
  return `${inner ? 'inset ' : ''}0 ${px(y)} ${px(blur)} ${px(spread)} ${colour}`;
}

const DEPTHS = { card: 'card', key: 'key', held: 'keyHeld', well: 'well' } as const;

describe("the website's look", () => {
  it('has every look by night and by day as the app paints it', () => {
    for (const look of LOOK_IDS) {
      for (const scheme of SCHEMES) {
        const selector = `[data-look=${SITE_LOOK[look]}][data-light=${SITE_TONE[scheme]}]`;
        const set = propertiesOf(selector);
        const wanted = expected(look, scheme);
        const written = Object.fromEntries(
          Object.keys(wanted).map((name) => [name, set.get(name)?.toUpperCase()]),
        );
        const same = Object.fromEntries(
          Object.entries(wanted).map(([name, value]) => [name, value.toUpperCase()]),
        );
        expect({ selector, ...written }).toEqual({ selector, ...same });
      }
    }
  });

  it("casts the app's own shadows: a card, a key, a key held down and a well", () => {
    for (const scheme of SCHEMES) {
      const set = propertiesOf(`[data-light=${SITE_TONE[scheme]}]`);
      for (const [name, surface] of Object.entries(DEPTHS)) {
        const layers = SURFACE_LAYERS[scheme][surface].map(shadowOf).join(',');
        expect([scheme, name, set.get(`--depth-${name}`)]).toEqual([scheme, name, layers]);
      }
    }
  });

  it('makes what is pressed a raised key that sinks while it is held', () => {
    const rules = css('depth.css');
    for (const part of ['.btn', '.chip', '.choice', '.bigbtn', '.tog', '.look']) {
      const escaped = part.replace('.', '\\.');
      expect(rules).toMatch(new RegExp(`${escaped}[^{}]*\\{[^}]*var\\(--depth-key\\)`));
      expect(rules).toMatch(new RegExp(`${escaped}:active[^{}]*\\{[^}]*var\\(--depth-held\\)`));
    }
  });

  it('keeps the words on a pressed key readable from its top to its foot', () => {
    const flat = '[data-look=classic][data-light=day] .tog[aria-pressed=true]:not(.dry)';
    expect(css('depth.css')).toContain(`${flat}{background:var(--ses-top)}`);
    for (const look of LOOK_IDS) {
      for (const scheme of SCHEMES) {
        const site = `[data-look=${SITE_LOOK[look]}][data-light=${SITE_TONE[scheme]}]`;
        const set = propertiesOf(site);
        const ends = flat.startsWith(site)
          ? ['ses-top', 'dry-top', 'dry-low']
          : ['ses-top', 'ses-low', 'dry-top', 'dry-low'];
        for (const end of ends) {
          const words = set.get(end.startsWith('ses') ? '--on-ses' : '--on-dry') ?? '';
          const ratio = contrastRatio(words, set.get(`--${end}`) ?? '');
          expect({ site, end, readable: ratio >= 4.5 }).toEqual({ site, end, readable: true });
        }
      }
    }
  });
});
