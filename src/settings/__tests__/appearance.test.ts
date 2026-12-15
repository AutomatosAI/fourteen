// Settings' Appearance and the two ways to Settings, read from the source (nothing renders in
// node): every choice has its word, the section writes the app's one theme choice, Settings shows it
// first, and Me opens Settings from its bar as well as from its last row. What a choice does, and
// that it is kept, is src/styles/__tests__/theme-choice.test.ts; that it stays through a sign-out is
// src/session/__tests__/leave.test.ts.

import { describe, expect, it } from 'vitest';

import { codeOf } from '../../release/__tests__/support/code';
import { THEME_CHOICES } from '../../styles/theme-choice';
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
