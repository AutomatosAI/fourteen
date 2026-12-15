// Settings' Appearance and the two ways to Settings, read from the source (nothing renders in
// node): every choice has its word, the section writes the app's theme choice and its look (the
// four previews, each painted from its own look, a radio group under Light / Dark / System),
// Settings shows it first, and Me opens Settings from its bar as well as from its last row. What a choice does, and
// that it is kept, is src/styles/__tests__/theme-choice.test.ts; that it stays through a sign-out is
// src/session/__tests__/leave.test.ts.

import { describe, expect, it } from 'vitest';

import { codeOf } from '../../release/__tests__/support/code';
import { THEME_CHOICES } from '../../styles/theme-choice';
import { LOOK_IDS, LOOK_ROLES, tokensFor } from '../../styles/tokens';
import { lookOptions } from '../look-picker';
import { SETTINGS_COPY } from '../strings';

describe('Settings, Appearance', () => {
  it('has a word for every choice, System first', () => {
    expect(THEME_CHOICES.map((choice) => SETTINGS_COPY.themes[choice])).toEqual([
      'System',
      'Light',
      'Dark',
    ]);
  });

  it('shows the kept choice and sets it through the theme', () => {
    const section = codeOf('src/settings/AppearanceSection.tsx');
    expect(section).toContain('const { choice, setChoice } = useTheme();');
    expect(section).toContain('value={choice}');
    expect(section).toContain('onChange={setChoice}');
  });

  it('is the first section on the screen', () => {
    const screen = codeOf('src/settings/SettingsScreen.tsx');
    const at = screen.indexOf('<AppearanceSection />');
    expect(at).toBeGreaterThan(-1);
    expect(screen.indexOf('<ReminderSection />')).toBeGreaterThan(at);
  });
});

describe('the way to Settings', () => {
  it('Me opens it from the bar and from its last row', () => {
    const screen = codeOf('src/me/MeScreen.tsx');
    const header = screen.slice(
      screen.indexOf('<Header'),
      screen.indexOf('PLACE_COPY.me.label') + 400,
    );
    expect(header).toContain('accessibilityLabel: ME_COPY.settings');
    expect(screen.match(/router\.push\(routes\.settings\)/g)).toHaveLength(2);
  });
});

describe('Settings, Appearance: the looks', () => {
  it('names the four looks in plain words, Night match first', () => {
    expect(LOOK_IDS.map((look) => SETTINGS_COPY.looks[look])).toEqual([
      'Night match',
      'Racing green',
      'Late licence',
      'Classic',
    ]);
  });

  it.each(['light', 'dark'] as const)(
    "paints each look's drawing from that look's own colours (%s)",
    (scheme) => {
      const options = lookOptions(scheme);
      expect(options.map((option) => option.look)).toEqual([...LOOK_IDS]);
      for (const { look, name, paint } of options) {
        const { colours } = tokensFor(look, scheme);
        const roles = LOOK_ROLES[look][scheme];
        expect(name).toBe(SETTINGS_COPY.looks[look]);
        expect(paint).toEqual({
          page: colours.background,
          card: colours.card,
          line: colours.border,
          dry: roles.dry,
          session: roles.session,
          crown: roles.crown,
        });
      }
      expect(new Set(options.map((option) => option.paint.page)).size).toBe(LOOK_IDS.length);
    },
  );

  it('sits under Light / Dark / System and sets the look through the theme', () => {
    const section = codeOf('src/settings/AppearanceSection.tsx');
    expect(section.indexOf('<LookPicker />')).toBeGreaterThan(section.indexOf('<SegmentedControl'));
    const picker = codeOf('src/settings/LookPicker.tsx');
    expect(picker).toContain('const { look, setLook, scheme } = useTheme();');
    expect(picker).toContain('onPick={() => setLook(option.look)}');
  });

  it('is a radio group of radios, each named, checked when picked, 44 pt at the least', () => {
    const picker = codeOf('src/settings/LookPicker.tsx');
    expect(picker).toContain('accessibilityRole="radiogroup"');
    expect(picker).toContain('accessibilityLabel={SETTINGS_COPY.lookLabel}');
    expect(picker).toContain('accessibilityRole="radio"');
    expect(picker).toContain('accessibilityLabel={option.name}');
    expect(picker).toContain('accessibilityState={{ checked: selected }}');
    expect(picker).toContain('minHeight: MIN_TOUCH');
  });

  it('shows the picked one by a ring and a tick, never colour alone, and its name wraps', () => {
    const picker = codeOf('src/settings/LookPicker.tsx');
    expect(picker).toContain('borderColor: selected ? colours.primary : colours.border');
    expect(picker).toMatch(/\{selected \? \(\s*<View[\s\S]*?<Check /);
    // the name is never cut to one line, so it wraps at the largest text sizes
    const name = picker.slice(
      picker.indexOf('{option.name}') - 120,
      picker.indexOf('{option.name}'),
    );
    expect(name).not.toContain('numberOfLines');
    // the drawing is decoration: hidden, the name says the look
    expect(picker).toMatch(/function Preview[\s\S]*?accessibilityElementsHidden/);
  });
});
