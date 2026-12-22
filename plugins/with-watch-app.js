// Config plugin: finishes the watch app @bacons/apple-targets makes, in two ways.
//
// 1. Core/ is kept to its sources. The library gives a target its whole folder (an Xcode synchronised
//    folder): every Swift file under targets/watch is compiled into the watch app. Core/ is also a
//    Swift package, so that its logic can be tested without a Mac, and two of its parts would not
//    compile there: Package.swift (it imports PackageDescription) and Tests/ (they import XCTest). They
//    become the target's exceptions, beside the Info.plist and expo-target.config.js the library
//    already leaves out. The app and `swift test` compile the same Sources/.
//
// 2. The watch app keeps its own privacy manifest. During `pod install` React Native adds the iPhone
//    app's PrivacyInfo.xcprivacy to every app target whose resources name none
//    (react-native/scripts/cocoapods/privacy_manifest_utils.rb), and it cannot see one that comes with a
//    synchronised folder. The watch app then has two, and Xcode stops: "Multiple commands produce".
//    So the watch's own is named in its resources, and left out of what the folder brings.
//
// Order: listed BEFORE @bacons/apple-targets in app.json. A mod registered earlier runs later, and
// this one needs the target the library makes. With no watch target it stops the build: a silent miss
// would come back as a compile error that names neither.

const fs = require('node:fs');
const path = require('node:path');

const { withXcodeProjectBeta } = require('@bacons/apple-targets/build/with-bacons-xcode');

const WATCH_DIR = 'targets/watch';
const CORE_DIR = 'Core';
const PRIVACY_FILE = 'PrivacyInfo.xcprivacy';

/** Every file under `dir`, relative to `base`, with forward slashes. */
function filesUnder(dir, base) {
  if (!fs.existsSync(dir)) return [];
  return fs
    .readdirSync(dir, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => path.relative(base, path.join(entry.parentPath, entry.name)))
    .map((file) => file.split(path.sep).join('/'));
}

/** The files of Core/ the app must not compile: the manifest and the tests, relative to targets/watch. */
function notTheApp(projectRoot) {
  const watch = path.join(projectRoot, WATCH_DIR);
  return [
    `${CORE_DIR}/Package.swift`,
    ...filesUnder(path.join(watch, CORE_DIR, 'Tests'), watch),
  ].sort();
}

/** The watch app in the Xcode project (live objects): its target, its folder and the folder's exceptions. */
function watchAppIn(project) {
  const target = project.rootObject.props.targets.find((one) => one.isWatchOSTarget?.());
  const folder = target?.props.fileSystemSynchronizedGroups?.find(
    (group) => group.props.path === path.basename(WATCH_DIR),
  );
  const exceptions = folder?.props.exceptions?.find((set) => set.props.target === target);
  if (!exceptions) {
    throw new Error(
      'with-watch-app: no watch target in the Xcode project. Is it listed before @bacons/apple-targets?',
    );
  }
  return { target, folder, exceptions };
}

/** Adds `files` to what the watch app does not take from its folder. */
function leaveOut(project, files) {
  const { exceptions } = watchAppIn(project);
  const listed = exceptions.props.membershipExceptions ?? [];
  exceptions.props.membershipExceptions = [...new Set([...listed, ...files])].sort();
}

/** Names the watch's own privacy manifest in its resources, once, in place of the folder's copy. */
function nameThePrivacyFile(project) {
  const { target, folder } = watchAppIn(project);
  const targets = project.rootObject.props.mainGroup
    .getChildGroups()
    .find((group) => group.props.children.includes(folder));
  if (!targets) throw new Error('with-watch-app: the watch folder is in no group of the project.');
  const file = `${path.basename(WATCH_DIR)}/${PRIVACY_FILE}`;
  const reference =
    targets.props.children.find((child) => child.props.path === file) ??
    targets.createFile({ path: file, sourceTree: '<group>', lastKnownFileType: 'text.xml' });
  target.getResourcesBuildPhase().ensureFile({ fileRef: reference });
  leaveOut(project, [PRIVACY_FILE]);
}

const withWatchApp = (config) =>
  withXcodeProjectBeta(config, async (next) => {
    leaveOut(next.modResults, notTheApp(next.modRequest.projectRoot));
    nameThePrivacyFile(next.modResults);
    return next;
  });

module.exports = withWatchApp;
module.exports.leaveOut = leaveOut;
module.exports.notTheApp = notTheApp;
