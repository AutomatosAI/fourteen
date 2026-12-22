// The watch face and the Smart Stack (PRD-009 US-910): a WidgetKit extension inside the watch app,
// linked by @bacons/apple-targets at prebuild. It reads what the watch app leaves in the App Group the
// two share; it has no other entitlement, makes no call and holds no sign-in.

/** @type {import('@bacons/apple-targets/app.plugin').ConfigFunction} */
module.exports = () => ({
  type: 'watch-widget',
  name: 'FourteenWatchWidgets',
  displayName: 'Fourteen',
  bundleIdentifier: 'com.automatos.fourteen.watchkitapp.widgets',
  deploymentTarget: '10.0',
  entitlements: {
    'com.apple.security.application-groups': ['group.com.automatos.fourteen.watch'],
  },
});
