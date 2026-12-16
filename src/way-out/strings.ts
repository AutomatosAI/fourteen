// The way-out card's words (PRD-003 US-306): fixed and reviewed, never a model's, so the card
// carries no AI caption. The offer names the other app only by the name the server's settings give.

export const WAY_OUT_COPY = Object.freeze({
  stepBack: 'You can step back instead: off the boards, still in the chat, and nobody is told.',
  stepBackButton: 'Step back',
  leave: 'Leave the group',
  /** With several groups (PRD-003 US-301): the group on screen, named. */
  stepBackFrom: (group: string) =>
    `You can step back from ${group} instead: off its boards, still in its chat, and nobody is told.`,
  leaveNamed: (group: string) => `Leave ${group}`,
  notNow: 'Not now',
  offer: (name: string) =>
    `Some weeks need more than a group chat. ${name} is a quieter app from the same people, made for hard days. It’s separate: nothing from here goes with you.`,
  haveALook: 'Have a look',
  storeDidNotOpen: 'The store didn’t open. Try again in a moment.',
});
