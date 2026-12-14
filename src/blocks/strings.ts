// User-facing copy for blocking (US-120). The blocked person is not told and sees nothing
// different.

export const BLOCK_COPY = Object.freeze({
  /** The action on a message (wired there). */
  block: (name: string) => `Block ${name}`,
  confirmTitle: (name: string) => `Block ${name}?`,
  confirmBody: (name: string) => `Blocking hides ${name}’s messages from you; they aren’t told.`,
  confirm: 'Block',
  cancel: 'Cancel',
  /** Settings. */
  row: 'Blocked people',
  rowSummary: (count: number) => (count === 1 ? '1 person' : `${count} people`),
  title: 'Blocked people',
  intro: 'Their messages are hidden from you. They aren’t told.',
  unblock: 'Unblock',
  unblockLabel: (name: string) => `Unblock ${name}`,
  none: 'Nobody blocked.',
  loading: 'Reading who you blocked…',
});

export const BLOCK_REFUSALS = Object.freeze({
  memberNotFound: 'That person isn’t in the group any more.',
  noGroup: 'You’re not in a group any more.',
});
