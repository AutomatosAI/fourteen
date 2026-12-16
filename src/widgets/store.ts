// Where the widget note is left, and the one writer over it (US-308). The note is written only
// when it changes, from answers the app already holds; it is cleared by Sign out, an ended session,
// delete all (src/session/leave.ts) and leaving a group (src/leaving/on-phone.ts), and the
// widgets drawn again at once, so a home screen shows "Open Fourteen", never the last person's
// week. Each phone keeps it in its own place (the ports, shelf.ts and shelf.android.ts):
// - iPhone: the App Group's shared defaults (WIDGET_APP_GROUP, WIDGET_NOTE_KEY), the one place the
//   widget extension can read; Apple's file protection keeps it until the phone is first unlocked.
// - Android: the app's encrypted store (WIDGET_NOTE_STORAGE_KEY), which the widget's task reads in
//   the app's own process; Sign out empties that store whatever else happens.
// A failure is logged by its class only, never the note, and never stops what the person was doing.
// Pure over the port.

import { logger } from '../lib/logger';
import type { WidgetNote } from './note';

/** The App Group the app and its widget extension share (app.json, targets/widget). */
export const WIDGET_APP_GROUP = 'group.com.automatos.fourteen';
/** The note's key in the App Group's defaults (targets/widget/Note.swift reads it). */
export const WIDGET_NOTE_KEY = 'fourteen.widget-note';
/** The note's key in the encrypted store on Android: the template's automatos.* names. */
export const WIDGET_NOTE_STORAGE_KEY = 'automatos.widget-note';

/** One phone's place for the note, and its widgets told to draw again. */
export type WidgetShelf = Readonly<{
  put: (json: string) => void;
  clear: () => void;
}>;

export type WidgetWriter = Readonly<{
  /** Leaves the note if it differs from the last one left; never throws. */
  write: (note: WidgetNote) => void;
  /** Takes the note away and redraws: the widgets say "Open Fourteen". Never throws. */
  clear: () => void;
}>;

const classOf = (error: unknown) => (error instanceof Error ? error.name : typeof error);

export function createWidgetWriter(shelf: WidgetShelf): WidgetWriter {
  let last: string | null = null;
  return Object.freeze({
    write: (note: WidgetNote) => {
      const json = JSON.stringify(note);
      if (json === last) return;
      try {
        shelf.put(json);
        last = json;
      } catch (error) {
        logger.warn('[widgets] could not leave the widget note', classOf(error));
      }
    },
    clear: () => {
      last = null;
      try {
        shelf.clear();
      } catch (error) {
        logger.warn('[widgets] could not clear the widget note', classOf(error));
      }
    },
  });
}
