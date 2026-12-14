// User-facing copy for What Auto knows (C-17), word for word as the frame has it where it has it. A
// memory's row shows its date only: the server does not say which coach it was told to, so the
// frame's "You told Trainer" is not drawn.

export const MEMORIES_COPY = Object.freeze({
  title: 'What Auto knows',
  lead: 'Auto remembers these to coach you. Only you and the coaches see them.',
  onlyYou: 'Only you',
  forget: 'Forget',
  forgetLabel: (text: string) => `Forget: ${text}`,
  forgetAll: 'Forget all of it',
  confirmTitle: 'Forget all of it?',
  confirmBody: 'The coaches stop knowing every one of these. This can’t be undone.',
  confirm: 'Forget all of it',
  cancel: 'Keep them',
  forgotten: 'Forgotten.',
  allForgotten: 'All forgotten.',
  someLeft: 'Some are still there. Try again to forget the rest.',
  busy: 'Already forgetting. Give it a moment.',
  tryAgain: 'Try again',
  empty: 'Nothing yet',
  emptyNote: 'What you tell the coaches that’s worth keeping shows here.',
  loading: 'Loading what Auto knows…',
  failed: 'That didn’t load',
  failedNote: 'Try again in a moment.',
  notForgotten: 'That wasn’t forgotten. Try again.',
});
