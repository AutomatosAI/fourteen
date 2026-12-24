// The app's entry (package.json "main"): expo-router's, then the home-screen widgets' task
// (src/widgets/register.ts; on Android it draws the widgets in the app's process, US-308) and the link
// to the Apple Watch (src/watch/register.ts, PRD-009 US-909).

import 'expo-router/entry';

import './src/watch/register';
import { registerWidgets } from './src/widgets/register';

registerWidgets();
