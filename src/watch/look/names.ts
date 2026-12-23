// What the watch app and its face both have to say the same (PRD-009 US-910): the App Group the face's
// note is left in and its key, the faces' kinds, and the address a face opens the app with. Swift reads
// them from what scripts/generate-watch-theme.ts writes.

export const WATCH_APP_GROUP = 'group.com.automatos.fourteen.watch';
export const FACE_NOTE_KEY = 'note';
/** The version of the face's note (FaceNote in Core/WristShowing.swift): another is not read. */
export const FACE_NOTE_VERSION = 1;

/** "Your week": the score and its lamps. */
export const FACE_WEEK_KIND = 'FourteenWatchWeek';
/** "Start a workout": opens the app at its workouts. */
export const FACE_START_KIND = 'FourteenWatchStart';

/** Heard by the watch app alone, from its own face: it carries nothing. */
export const FACE_START_LINK = 'fourteen-watch://workout';
