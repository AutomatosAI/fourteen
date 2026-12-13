// User-facing copy for the shared primitives (one strings module per feature). The words an error
// shows come from src/api/strings.ts through userMessage(); these are the frames around them.

export const UI_COPY = Object.freeze({
  loading: 'Loading…',
  errorTitle: 'Something went wrong',
  retry: 'Try again',
  /** The sheet's backdrop, for TalkBack (VoiceOver closes a sheet with the escape gesture). */
  closeSheet: 'Close',
  /** The Header's way back, for VoiceOver (the button shows a chevron only). */
  back: 'Back',
  /** A switch's state in a word beside it (§4.6: never only a colour). */
  switchOn: 'On',
  switchOff: 'Off',
});
