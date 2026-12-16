// Android's place for the widget note (store.ts): the app's encrypted store, then each widget on
// the home screen drawn again (draw.android.tsx). The widgets' own task (register.android.ts) reads
// the same entry. The twin of shelf.ts.

import { requestWidgetUpdate } from 'react-native-android-widget';

import { logger } from '../lib/logger';
import { appStorage } from '../storage/mmkv';
import { drawWidget } from './draw.android';
import { WIDGET_NAMES } from './names';
import { parseNote, type WidgetNote } from './note';
import { createWidgetWriter, WIDGET_NOTE_STORAGE_KEY } from './store';

const classOf = (error: unknown) => (error instanceof Error ? error.name : typeof error);

/** The note the store holds, or none: an unreadable store is no note ("Open Fourteen"). */
export function readWidgetNote(): WidgetNote | null {
  try {
    return parseNote(appStorage().getItem(WIDGET_NOTE_STORAGE_KEY));
  } catch {
    // the store could not be opened: the widget asks the person to open the app
    return null;
  }
}

function redraw(): void {
  for (const widgetName of WIDGET_NAMES) {
    requestWidgetUpdate({
      widgetName,
      renderWidget: (info) => drawWidget(info, readWidgetNote()),
    }).catch((error: unknown) => {
      logger.warn('[widgets] could not draw a widget again', classOf(error));
    });
  }
}

export const appWidgets = createWidgetWriter({
  put: (json) => {
    appStorage().setItem(WIDGET_NOTE_STORAGE_KEY, json);
    redraw();
  },
  clear: () => {
    appStorage().removeItem(WIDGET_NOTE_STORAGE_KEY);
    redraw();
  },
});
