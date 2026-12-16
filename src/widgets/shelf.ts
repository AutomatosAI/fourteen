// The iPhone's place for the widget note (store.ts): the App Group's shared defaults, written
// through @bacons/apple-targets' ExtensionStorage module, then WidgetKit told to reload every
// timeline. The widget extension (targets/widget) reads the same key. Android's is shelf.android.ts.

import { ExtensionStorage } from '@bacons/apple-targets';

import { createWidgetWriter, WIDGET_APP_GROUP, WIDGET_NOTE_KEY } from './store';

let shared: ExtensionStorage | null = null;
const defaults = () => (shared ??= new ExtensionStorage(WIDGET_APP_GROUP));

export const appWidgets = createWidgetWriter({
  put: (json) => {
    defaults().set(WIDGET_NOTE_KEY, json);
    ExtensionStorage.reloadWidget();
  },
  clear: () => {
    defaults().remove(WIDGET_NOTE_KEY);
    ExtensionStorage.reloadWidget();
  },
});
