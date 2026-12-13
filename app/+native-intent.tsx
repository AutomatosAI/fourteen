// Links the phone hands the app, before expo-router resolves them: the app's root opens home, an
// invite link opens the invite route (or That link goes nowhere) and every other link opens Lost. The table is src/navigation/outside-links.ts; this file only
// delegates. Not a screen.
import type { NativeIntent } from 'expo-router';

import { appPathForOutsideLink } from '../src/navigation/outside-links';

export const redirectSystemPath: NonNullable<NativeIntent['redirectSystemPath']> = ({ path }) =>
  appPathForOutsideLink(path);
