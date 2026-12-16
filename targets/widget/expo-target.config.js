// The iPhone's home-screen widgets (US-308): a WidgetKit extension, linked into the app by
// @bacons/apple-targets at prebuild. It shares one App Group with the app, where the app leaves
// the widget note (src/widgets/store.ts); it has no other entitlement, makes no network call and
// holds no sign-in. iOS 17 is the app's own minimum (app.json, expo-build-properties).

/** @type {import('@bacons/apple-targets/app.plugin').ConfigFunction} */
module.exports = () => ({
  type: 'widget',
  name: 'FourteenWidgets',
  displayName: 'Fourteen',
  bundleIdentifier: 'com.automatos.fourteen.widget',
  deploymentTarget: '17.0',
  entitlements: {
    'com.apple.security.application-groups': ['group.com.automatos.fourteen'],
  },
});
