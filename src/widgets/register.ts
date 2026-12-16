// The widgets' task, registered at the app's start (index.ts). An iPhone's widget is its own
// extension (targets/widget) and runs no JavaScript, so there is nothing to register here;
// Android's is register.android.ts.

export function registerWidgets(): void {
  // nothing on this phone: WidgetKit reads the note itself
}
