// The permission audit's allowed list (permissions.test.ts, R08): the files allowed to import the
// photo picker as a value.

import { reasoned } from './types';

export const PICKER_CALLERS = reasoned(
  'US-209: the one file that calls expo-image-picker (the camera after its ask, or the system picker with no library permission), exif: false; prepare.ts redraws what it hands over',
  ['src/photos/picker.ts'],
);
