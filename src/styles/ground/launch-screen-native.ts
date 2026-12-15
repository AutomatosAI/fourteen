// The app's one launch screen (launch-screen.ts) over expo-splash-screen. The root layout holds it
// at module scope; the root ground and the root error screen hide it.

import * as SplashScreen from 'expo-splash-screen';

import { createLaunchScreen } from './launch-screen';

export const launchScreen = createLaunchScreen({
  hold: () => SplashScreen.preventAutoHideAsync(),
  hide: () => SplashScreen.hideAsync(),
});
