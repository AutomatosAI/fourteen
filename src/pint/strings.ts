// User-facing copy for the pint button (C-09 Pint sheet, C-09 Auto private thread), word for word as
// the frames have them, but "them" for the frame's "him": the app knows nobody's gender. The
// morning's follow-up has no frame: its words are the app's own.

export const PINT_COPY = Object.freeze({
  button: 'Thinking about a drink?',
  sheetTitle: 'Thinking about a drink?',
  sheetLead: 'Fair enough. Who do you want to tell?',
  justAuto: 'Just Auto',
  justAutoNote: 'Private. The group never sees it.',
  tellGroup: 'Tell the group',
  /** With several groups (PRD-003 US-301): the group it tells, named. */
  tellNamed: (group: string) => `Tell ${group}`,
  tellsWhich: (group: string) => `“Tell” goes to ${group}`,
  tellGroupNote: (name: string) =>
    `They’ll see: “${name} is thinking about a pint. Talk them out of it.”`,
  neverMind: 'Never mind',
  /** The fixed line in Auto's thread for the tap: not a message, no AI caption. */
  tapped: 'You tapped “Thinking about a drink?”',
  quickReplies: Object.freeze(['It’s habit', 'Someone’s leaving do', 'Rough day']),
  failed: 'That didn’t go through. Nothing was sent. Try again?',
  busy: 'Auto is still answering. Try again in a moment.',
  followUpTitle: 'Yesterday you thought about a drink',
  followUpBody: 'How did it go?',
  followUpTold: 'Tell Auto',
  followUpDismiss: 'Done',
});
