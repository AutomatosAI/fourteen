// Android's widgets' task (react-native-android-widget): when a widget is added, resized or due
// for its update (every half hour, app.json), it is drawn from the note the app left. The task
// runs in the app's process with no screen; it reads the encrypted store and nothing else, and
// asks the server for nothing. Registered at the app's start (index.ts).

import { registerWidgetTaskHandler } from 'react-native-android-widget';

import { drawWidget } from './draw.android';
import { readWidgetNote } from './shelf.android';

export function registerWidgets(): void {
  registerWidgetTaskHandler(async ({ widgetInfo, widgetAction, renderWidget }) => {
    if (widgetAction === 'WIDGET_DELETED' || widgetAction === 'WIDGET_CLICK') return;
    renderWidget(drawWidget(widgetInfo, readWidgetNote()));
  });
}
