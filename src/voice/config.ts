// The voice's numbers (PRD-009 US-905): how late a cue may be, how often the clock is looked at, and
// Settings' speed. Pure.

/** A cue this late or later than this is dropped, never said late. */
export const CUE_LATE_MS = 1_500;

/** How often a running clock is looked at for "Halfway" and the last three seconds. */
export const VOICE_TICK_MS = 200;

/** The voice's own speed and pitch. */
export const SPEECH_RATE = 1;
export const SPEECH_PITCH = 1;

/** Settings' Speed slider: around the voice's own speed. */
export const SPEECH_RATE_LIMITS = Object.freeze({ min: 0.8, max: 1.2, step: 0.05 });
