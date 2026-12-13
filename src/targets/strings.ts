// User-facing copy for Your targets (C-07), word for word as the frame has it. The Weight row is
// part 2's (the phone's own store): not drawn here.

export const TARGETS_COPY = Object.freeze({
  title: 'Your targets',
  lead: 'Change them any time. A change counts from this week.',
  sessions: 'Sessions a week',
  sessionsDetail: 'Meet it and you score 2 points.',
  fewer: 'Fewer sessions',
  more: 'More sessions',
  /** What VoiceOver and TalkBack hear for the number between the two buttons. */
  sessionsValue: (count: number) => `${count} ${count === 1 ? 'session' : 'sessions'} a week`,
  dryMonth: (month: string) => `Dry ${month}`,
  dryDays: 'Dry days',
  dryDetail: 'One point for every dry day.',
  groupSees: 'The group sees this',
  done: 'Done',
  saveFailed: 'Your targets weren’t saved. Try again.',
  /** Me's row (C-15). */
  row: 'Your targets',
  rowSummary: (count: number) => `${count} a week`,
});
