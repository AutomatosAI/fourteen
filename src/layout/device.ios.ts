// The device's own word on an iPhone or an iPad (the iPad standard, T8). This is the one file that
// asks which of the two it is (eslint.config.js holds every other to the room, T1). A narrow window
// on an iPad is the phone's layout, and it is still an iPad: what is kept on it is not on the phone.

import { Platform } from 'react-native';

import type { DeviceWord } from './device';

export function deviceWord(): DeviceWord {
  return Platform.OS === 'ios' && Platform.isPad ? 'iPad' : 'phone';
}
