// The app's entry (package.json "main"): expo-router's, then the home-screen widgets' task
// (src/widgets/register.ts; on Android it draws the widgets in the app's process, US-308).

import 'expo-router/entry';

import { registerWidgets } from './src/widgets/register';

registerWidgets();
