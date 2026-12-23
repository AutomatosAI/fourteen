// The device's own word (the iPad standard, T8): the one function every sentence about "this phone"
// asks. This file is the answer where there is no iPad to ask about (Android, and the tests); on
// Apple's devices the build takes device.ios.ts beside it.

export type DeviceWord = 'phone' | 'iPad';

export function deviceWord(): DeviceWord {
  return 'phone';
}
