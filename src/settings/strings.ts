// User-facing copy for the Settings screen (one strings module per feature). Nothing about plans
// (D8).

export const SETTINGS_COPY = Object.freeze({
  title: 'Settings',
  /** Light, Dark or System: the phone's own setting. */
  appearance: 'Appearance',
  appearanceLabel: 'Appearance: system, light or dark',
  themes: Object.freeze({ system: 'System', light: 'Light', dark: 'Dark' }),
  /** The four looks, each light and dark: the colours, not the layout. */
  lookTitle: 'Colours',
  lookLabel: 'Colours: pick a look',
  looks: Object.freeze({
    'night-match': 'Night match',
    'racing-green': 'Racing green',
    'late-licence': 'Late licence',
    classic: 'Classic',
  }),
  /** The section that holds Sign out (app standard 8.4). */
  account: 'Account',
  /** What the group sees and Blocked people. */
  privacy: 'Privacy',
});
