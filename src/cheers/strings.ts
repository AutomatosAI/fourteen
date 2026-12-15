// User-facing copy for cheers (PRD-002 US-207). A cheer never scores.

export const CHEER_COPY = Object.freeze({
  cheer: 'Cheer',
  by: (names: string) => `Cheered by ${names}`,
  you: 'you',
  failed: 'That cheer didn’t go. Try again.',
});
