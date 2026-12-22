// The Apple Watch app (PRD-009 part F): one SwiftUI target, put inside the iPhone app (Watch/) by
// @bacons/apple-targets at prebuild. It has no sign-in and calls no server: it talks to the person's
// own iPhone. watchOS 10 is the one that goes with the app's lowest iOS, 17. Apple asks that its id
// start with the iPhone app's.
//
// HealthKit: the workout is saved to Apple Health and its heart rate shown (US-908). The App Group is
// the watch's own, shared with the watch face (targets/watch-widgets) and with nothing on the iPhone:
// an App Group never crosses between two devices.
//
// Core/ is a Swift package, so its logic is tested on Linux. Its sources are compiled into this
// target; its manifest and its tests are kept out of it by plugins/with-watch-core.js.

/** @type {import('@bacons/apple-targets/app.plugin').ConfigFunction} */
module.exports = () => ({
  type: 'watch',
  name: 'FourteenWatch',
  displayName: 'Fourteen',
  bundleIdentifier: 'com.automatos.fourteen.watchkitapp',
  deploymentTarget: '10.0',
  icon: '../../assets/brand/icon.png',
  entitlements: {
    'com.apple.developer.healthkit': true,
    'com.apple.security.application-groups': ['group.com.automatos.fourteen.watch'],
  },
});
