// User-facing copy for leaving a group and removing a person (US-119, US-120), word for word as
// the brief has it where it gives the words.

export const LEAVING_COPY = Object.freeze({
  /** Group settings' rows (wired there). */
  leaveRow: 'Leave the group',
  removeRow: 'Remove a person',
  /** The confirm sheet for leaving. */
  leaveTitle: (group: string) => `Leave ${group}?`,
  member: 'Your days and check-ins in this group are deleted. What you wrote in the chat stays.',
  ownerWithOthers: (name: string) => `You’re the owner: ${name} takes over.`,
  last: 'You’re the last one here. The group and its chat go with you.',
  leave: 'Leave',
  leaving: 'Leaving…',
  /** The confirm sheet for removing a person. */
  removeTitle: (name: string) => `Remove ${name}?`,
  removeBody: 'They can’t join this group again.',
  remove: 'Remove',
  cancel: 'Cancel',
  /** The gate's line after leaving or being removed (wired there). */
  noLongerIn: (group: string) => `You’re no longer in ${group}.`,
});

/** The words for a refusal of leaving or removing, by the server's code. */
export const LEAVING_REFUSALS = Object.freeze({
  noGroup: 'You’re not in a group any more.',
  ownerOnly: 'Only the owner can remove someone.',
  memberNotFound: 'That person isn’t in the group any more.',
});
