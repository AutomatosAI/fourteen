// The selected tab's name pill (tab-pill.ts), pure and from source: five places fit a 320 pt phone
// at the largest text the bar allows with every other tab at the 44 pt touch target and the pill's
// name never drawn past its room; the fit falls back to the icon alone only where a few letters
// would not fit; the pill's icon and name read on its tinted fill in every palette; and the bar
// stays the drawn one (rule 5.4, D3), a tab per place named by its word, with the spring off under
// Reduce Motion.

import { readFileSync } from 'node:fs';
import path from 'node:path';

import { describe, expect, it } from 'vitest';

import { PLACE_COPY } from '../../places/strings';
import { blendOver } from '../../styles/tokens/colour-read';
import { LOOK_IDS, LOOK_ROLES, tokensFor } from '../../styles/tokens';
import { TYPE_SPECS } from '../../styles/type';
import { MARK_CONTRAST, TEXT_CONTRAST, markRatio } from '../accent';
import { MIN_TOUCH } from '../paint';
import { TAB_BAR_CHROME, TAB_LABEL_SCALING, TABS_MOST, tabInk } from '../tab-bar';
import {
  TAB_PILL,
  tabLabelSize,
  tabLabelWhole,
  tabLabelWidth,
  tabPillFit,
  tabPillPaint,
  type TabPillFitInput,
} from '../tab-pill';
import { textRole } from '../variants';

/** Fourteen's five places' words (src/places/tabs.ts draws them; its icons need React Native). */
const FOURTEEN_TABS = Object.values(PLACE_COPY).map((place) => ({ label: place.label }));

const read = (file: string) => readFileSync(path.resolve(__dirname, '..', file), 'utf8');

/** The bar's padding: 4 pt either side (TabBar.tsx: space1), on a phone with no side insets. */
const BAR_PADDING = 8;
const SMALLEST_PHONE = 320;
const FONT_SIZE = TYPE_SPECS[textRole('body', TAB_BAR_CHROME.labelLevel)].size;
const LARGEST = TAB_LABEL_SCALING.maxFontSizeMultiplier;

const input = (width: number, fontScale: number, count = TABS_MOST): TabPillFitInput => ({
  barWidth: width - BAR_PADDING,
  count,
  iconSize: TAB_BAR_CHROME.iconSize,
  fontSize: FONT_SIZE,
  fontScale,
});

describe('the pill fits five places on the smallest phone', () => {
  for (const fontScale of [1, 1.5, LARGEST, 3.1]) {
    it(`at text size ×${fontScale}: every other tab keeps 44 pt and the pill its room`, () => {
      const given = input(SMALLEST_PHONE, fontScale);
      const fit = tabPillFit(given);
      expect(fit.pillMaxWidth + (TABS_MOST - 1) * MIN_TOUCH).toBeLessThanOrEqual(given.barWidth);
      expect(fit.pillMaxWidth).toBeGreaterThanOrEqual(MIN_TOUCH);
      const chrome = TAB_PILL.paddingX * 2 + given.iconSize + TAB_PILL.gap;
      expect(fit.labelMaxWidth + chrome).toBeLessThanOrEqual(fit.pillMaxWidth);
      expect(fit.showLabel).toBe(true);
    });
  }

  it("draws every place's whole name at the phone's default text size", () => {
    const given = input(SMALLEST_PHONE, 1);
    const fit = tabPillFit(given);
    for (const tab of FOURTEEN_TABS)
      expect(tabLabelWhole(tab.label, fit, given), tab.label).toBe(true);
  });

  it('at the largest text, draws short names whole; a long one shrinks, then is cut', () => {
    const given = input(SMALLEST_PHONE, LARGEST);
    const fit = tabPillFit(given);
    const whole = FOURTEEN_TABS.filter((tab) => tabLabelWhole(tab.label, fit, given));
    expect(whole.map((tab) => tab.label)).toEqual(
      expect.arrayContaining(['Today', 'Group', 'Boards', 'Me']),
    );
    // never fewer than a few letters: the room holds leastLetters at the grown size
    const least = TAB_PILL.leastLetters * tabLabelSize(FONT_SIZE, LARGEST) * TAB_PILL.letterEm;
    expect(fit.labelMaxWidth).toBeGreaterThanOrEqual(least);
  });

  it('on a wider phone, every name is whole at the largest text', () => {
    const given = input(402, LARGEST);
    const fit = tabPillFit(given);
    for (const tab of FOURTEEN_TABS)
      expect(tabLabelWhole(tab.label, fit, given), tab.label).toBe(true);
  });

  it('caps the growth at the bar’s own cap: past it the name is no bigger', () => {
    expect(tabLabelSize(FONT_SIZE, 3.1)).toBe(tabLabelSize(FONT_SIZE, LARGEST));
    expect(tabLabelSize(FONT_SIZE, 0.8)).toBe(FONT_SIZE);
    expect(tabLabelSize(FONT_SIZE, Number.NaN)).toBe(FONT_SIZE);
    expect(tabLabelWidth('Today', FONT_SIZE, 1)).toBeCloseTo(5 * FONT_SIZE * TAB_PILL.letterEm);
  });
});

describe('the fall-back', () => {
  it('holds the icon alone where the room would not hold a few letters', () => {
    const fit = tabPillFit(input(240, LARGEST));
    expect(fit.showLabel).toBe(false);
    expect(tabLabelWhole('Me', fit, input(240, LARGEST))).toBe(false);
  });

  it('never gives the pill less than the touch target, nor the name a negative room', () => {
    const fit = tabPillFit(input(100, 1));
    expect(fit.pillMaxWidth).toBe(MIN_TOUCH);
    expect(fit.labelMaxWidth).toBe(0);
    expect(tabPillFit({ ...input(SMALLEST_PHONE, 1), barWidth: Number.NaN }).showLabel).toBe(false);
  });

  it('gives a frozen answer', () => {
    expect(Object.isFrozen(tabPillFit(input(SMALLEST_PHONE, 1)))).toBe(true);
  });
});

describe("the pill's paint reads in every palette (rule 10.4)", () => {
  const SCHEMES = ['light', 'dark'] as const;
  const palettes = LOOK_IDS.flatMap((look) =>
    SCHEMES.map((scheme) => ({ tokens: tokensFor(look, scheme), roles: LOOK_ROLES[look][scheme] })),
  );

  it.each(palettes.map((each) => [`${each.tokens.look} ${each.tokens.scheme}`, each] as const))(
    '%s: the icon at 3 to 1 and the name at 4.5 to 1 on the tinted fill over the bar',
    (_name, { tokens, roles }) => {
      const { colours } = tokens;
      const bar = colours[TAB_BAR_CHROME.ground];
      const paint = tabPillPaint(colours, tabInk(colours, true, roles.selectedTab), bar);
      const fill = blendOver(paint.fill, bar) ?? '';
      expect(markRatio(paint.icon, fill, colours.background)).toBeGreaterThanOrEqual(MARK_CONTRAST);
      expect(markRatio(paint.label, fill, colours.background)).toBeGreaterThanOrEqual(
        TEXT_CONTRAST,
      );
      // the fill is the selected-tab colour, tinted: the pill is told apart by its shape and name
      expect(paint.fill.slice(0, 7)).toBe(roles.selectedTab.slice(0, 7));
    },
  );
});

describe('the bar that draws it (read from source)', () => {
  const source = read('TabBar.tsx');

  it('stays the drawn bar, never the native tabs (rule 5.4, D3)', () => {
    expect(source).not.toMatch(/NativeTabs|unstable-native-tabs/);
    expect(read('../shell/AppTabs.tsx')).toMatch(/tabBar=\{\(props\) =>/);
  });

  it('names each tab by its word and says which is selected, at the touch target or more', () => {
    expect(source).toContain('accessibilityRole="tab"');
    expect(source).toContain('accessibilityLabel={item.label}');
    expect(source).toContain('accessibilityState={{ selected: item.selected }}');
    expect(source).toContain('minHeight: tabMinHeight(chrome.minHeight)');
    expect(source).toMatch(/minWidth: MIN_TAB/);
  });

  it('springs the pill, and under Reduce Motion does not move it', () => {
    expect(source).toContain('const still = useReduceMotion();');
    expect(source.match(/layout=\{still \? undefined : PILL_MOTION\}/g)).toHaveLength(1);
  });

  it('never draws the name past its room: a maximum width, shrunk to fit, then cut short', () => {
    expect(source).toMatch(/fit\s+level=\{chrome\.labelLevel\}/);
    expect(source).toContain('maxWidth: fit.labelMaxWidth');
    expect(source).toContain('{...TAB_LABEL_SCALING}');
  });

  it("takes each tab's height from its least height, never a flex share of a column", () => {
    // In the tab's own column (the view that springs) `flex: 1` measures from 0: the bar then keeps
    // room for no tab and draws them below the screen's edge, over the swipe home.
    const press = source.match(/press: \{[^}]*\}/)?.[0] ?? '';
    expect(press).not.toBe('');
    expect(press).not.toMatch(/\bflex(Basis)?:/);
    expect(source).toContain('minHeight: tabMinHeight(chrome.minHeight)');
  });
});
