// User-facing copy for the Settings screen (one strings module per feature). Nothing about plans
// (D8).

export const SETTINGS_COPY = Object.freeze({
  title: 'Settings',
  /** Light, Dark or System: the phone's own setting. */
  appearance: 'Appearance',
  appearanceLabel: 'Appearance: system, light or dark',
  themes: Object.freeze({ system: 'System', light: 'Light', dark: 'Dark' }),
  /** The section that holds Sign out (app standard 8.4). */
  account: 'Account',
  /** What the group sees and Blocked people. */
  privacy: 'Privacy',
});
