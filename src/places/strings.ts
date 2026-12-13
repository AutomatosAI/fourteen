// The five places' words (one strings module per feature): each tab's word as the bar shows it,
// and what a place says while it is empty (Coaches, until its wave). Today, Group, Boards and Me
// have their own screens and words.

export const PLACE_COPY = Object.freeze({
  today: Object.freeze({ label: 'Today', empty: 'Nothing here yet.' }),
  group: Object.freeze({ label: 'Group', empty: 'Nothing here yet.' }),
  boards: Object.freeze({ label: 'Boards', empty: 'Nothing here yet.' }),
  coaches: Object.freeze({ label: 'Coaches', empty: 'Nothing here yet.' }),
  me: Object.freeze({ label: 'Me', empty: 'Nothing here yet.' }),
});
