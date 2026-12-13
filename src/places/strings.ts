// The five places' words (one strings module per feature): each tab's word as the bar shows it,
// and what each place says while it is empty. Wave 0 builds the shell only, so every place says so
// honestly; the stories that fill them replace these lines.

export const PLACE_COPY = Object.freeze({
  today: Object.freeze({ label: 'Today', empty: 'Nothing here yet.' }),
  group: Object.freeze({ label: 'Group', empty: 'Nothing here yet.' }),
  boards: Object.freeze({ label: 'Boards', empty: 'Nothing here yet.' }),
  coaches: Object.freeze({ label: 'Coaches', empty: 'Nothing here yet.' }),
  me: Object.freeze({ label: 'Me', empty: 'Nothing here yet.' }),
});

export const ME_COPY = Object.freeze({
  /** The row that opens Settings (Sign out, About). */
  settings: 'Settings',
  settingsSummary: 'Sign out, about',
});
