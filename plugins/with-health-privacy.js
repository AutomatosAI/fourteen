// Config plugin: Health Connect's "privacy policy" link opens Fourteen's own page about health data,
// not the app's first screen. Google requires the screen the link opens to explain how the app uses
// and handles the person's health data.
//
// react-native-health-connect's plugin puts the rationale action
// (androidx.health.ACTION_SHOW_PERMISSIONS_RATIONALE, Android 13 and earlier) on the main activity
// and points the ViewPermissionUsageActivity alias (Android 14 and later) at it, so both opened the
// app as an ordinary launch: the intent carries no address React Native can read. This plugin moves
// both onto a small activity of the app's own, HealthPrivacyActivity, which opens the app at
// fourteen://health-privacy (src/navigation/outside-links.ts: the Health privacy screen) and
// closes. The activity's source is written at prebuild (no android/ folder is committed).
//
// Exported on purpose, so Health Connect (another app) can start it; harmless, as it reads nothing
// from the intent and only opens this app's own privacy screen, so a caller can do no more.
//
// Order: this plugin must be listed BEFORE react-native-health-connect in app.json. A manifest mod
// registered earlier runs later, so this one sees the library's filter and alias and moves them;
// listed after, the library would add its filter back to the main activity and Health Connect would
// find two activities for one action. src/config/__tests__/app-config.test.ts holds the order and
// the evaluated manifest.

const fs = require('node:fs');
const path = require('node:path');

const { withAndroidManifest, withDangerousMod } = require('expo/config-plugins');

const RATIONALE_ACTION = 'androidx.health.ACTION_SHOW_PERMISSIONS_RATIONALE';
const USAGE_ALIAS = 'ViewPermissionUsageActivity';
const ACTIVITY = 'HealthPrivacyActivity';
/** The link the activity opens: the app's scheme (app.json) and the screen's path. */
const PRIVACY_PATH = 'health-privacy';

const hasRationale = (filter) =>
  (filter.action ?? []).some((action) => action.$['android:name'] === RATIONALE_ACTION);

/** The Kotlin source of the activity, for the app's package and link. */
function activitySource(packageName, link) {
  return [
    `package ${packageName}`,
    '',
    'import android.app.Activity',
    'import android.content.Intent',
    'import android.net.Uri',
    'import android.os.Bundle',
    '',
    '// Written by plugins/with-health-privacy.js at prebuild. Health Connect opens this from its',
    "// permission screen's privacy link; it opens the app at its health privacy screen and closes.",
    `class ${ACTIVITY} : Activity() {`,
    '  override fun onCreate(savedInstanceState: Bundle?) {',
    '    super.onCreate(savedInstanceState)',
    `    val open = Intent(Intent.ACTION_VIEW, Uri.parse("${link}")).setPackage(packageName)`,
    '    startActivity(open)',
    '    finish()',
    '  }',
    '}',
    '',
  ].join('\n');
}

/** The manifest with the rationale filter and the usage alias moved onto the activity. New objects. */
function moveRationale(manifest) {
  const [application, ...others] = manifest.manifest.application ?? [];
  if (!application) throw new Error('with-health-privacy: the manifest has no application');
  const activities = (application.activity ?? []).map((activity) => ({
    ...activity,
    'intent-filter': (activity['intent-filter'] ?? []).filter((filter) => !hasRationale(filter)),
  }));
  const own = {
    $: {
      'android:name': `.${ACTIVITY}`,
      'android:exported': 'true',
      'android:excludeFromRecents': 'true',
      'android:noHistory': 'true',
      'android:theme': '@android:style/Theme.Translucent.NoTitleBar',
    },
    'intent-filter': [{ action: [{ $: { 'android:name': RATIONALE_ACTION } }] }],
  };
  const aliases = (application['activity-alias'] ?? []).map((alias) =>
    alias.$['android:name'] === USAGE_ALIAS
      ? { ...alias, $: { ...alias.$, 'android:targetActivity': `.${ACTIVITY}` } }
      : alias,
  );
  const ownName = `.${ACTIVITY}`;
  const kept = activities.filter((activity) => activity.$['android:name'] !== ownName);
  const moved = { ...application, activity: [...kept, own], 'activity-alias': aliases };
  return { ...manifest, manifest: { ...manifest.manifest, application: [moved, ...others] } };
}

function withHealthPrivacy(config) {
  const packageName = config.android?.package;
  if (!packageName) throw new Error('with-health-privacy: app.json has no android.package');
  const link = `${config.scheme}://${PRIVACY_PATH}`;
  const withManifest = withAndroidManifest(config, (next) => ({
    ...next,
    modResults: moveRationale(next.modResults),
  }));
  return withDangerousMod(withManifest, [
    'android',
    async (next) => {
      const root = next.modRequest.platformProjectRoot;
      const dir = path.join(root, 'app/src/main/java', ...packageName.split('.'));
      await fs.promises.mkdir(dir, { recursive: true });
      await fs.promises.writeFile(
        path.join(dir, `${ACTIVITY}.kt`),
        activitySource(packageName, link),
      );
      return next;
    },
  ]);
}

module.exports = withHealthPrivacy;
module.exports.ACTIVITY = ACTIVITY;
module.exports.PRIVACY_PATH = PRIVACY_PATH;
module.exports.RATIONALE_ACTION = RATIONALE_ACTION;
module.exports.activitySource = activitySource;
module.exports.moveRationale = moveRationale;
