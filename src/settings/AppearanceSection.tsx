// Settings' Appearance: Light, Dark or System (the phone's own setting, and the start), and below
// it the look, Night match (the start), Racing green, Late licence or Classic (LookPicker.tsx).
// Each choice repaints the app at once and is kept on this phone, through a sign-out too
// (src/styles/theme.tsx, src/session/leave.ts): it is the phone's, not the person's, and is never
// sent.

import { SegmentedControl, Section } from '../ui';
import { useTheme } from '../styles/theme';
import { THEME_CHOICES, type ThemeChoice } from '../styles/theme-choice';
import { LookPicker } from './LookPicker';
import { SETTINGS_COPY } from './strings';

const OPTIONS = Object.freeze(
  THEME_CHOICES.map((value) => ({ value, label: SETTINGS_COPY.themes[value] })),
);

export function AppearanceSection() {
  const { choice, setChoice } = useTheme();
  return (
    <Section title={SETTINGS_COPY.appearance}>
      <SegmentedControl<ThemeChoice>
        options={OPTIONS}
        value={choice}
        onChange={setChoice}
        accessibilityLabel={SETTINGS_COPY.appearanceLabel}
      />
      <LookPicker />
    </Section>
  );
}
