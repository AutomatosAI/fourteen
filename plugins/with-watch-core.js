// Config plugin: keeps the parts of targets/watch/Core that are not the app out of the watch app.
//
// @bacons/apple-targets gives a target its whole folder (an Xcode synchronised folder): every Swift
// file under targets/watch is compiled into the watch app. Core/ is also a Swift package, so that its
// logic can be tested without a Mac, and two of its parts would not compile there: Package.swift (it
// imports PackageDescription) and Tests/ (they import XCTest). This lists them as the target's
// exceptions, beside the Info.plist and expo-target.config.js the library already leaves out. Core's
// Sources/ stay in: the app and `swift test` compile the same files.
//
// Order: listed BEFORE @bacons/apple-targets in app.json. A mod registered earlier runs later, and
// this one needs the target the library makes. With no watch target it stops the build: a silent miss
// would come back as a compile error that names neither.

const fs = require('node:fs');
const path = require('node:path');

const { withXcodeProjectBeta } = require('@bacons/apple-targets/build/with-bacons-xcode');

const WATCH_DIR = 'targets/watch';
const CORE_DIR = 'Core';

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

/** Adds `files` to the exceptions of the watch folder in the Xcode project (a live object). */
function leaveOut(project, files) {
  const watchApp = project.rootObject.props.targets.find((target) => target.isWatchOSTarget?.());
  const folder = watchApp?.props.fileSystemSynchronizedGroups?.find(
    (group) => group.props.path === path.basename(WATCH_DIR),
  );
  const exceptions = folder?.props.exceptions?.find((set) => set.props.target === watchApp);
  if (!exceptions) {
    throw new Error(
      'with-watch-core: no watch target in the Xcode project. Is it listed before @bacons/apple-targets?',
    );
  }
  const listed = exceptions.props.membershipExceptions ?? [];
  exceptions.props.membershipExceptions = [...new Set([...listed, ...files])].sort();
}

const withWatchCore = (config) =>
  withXcodeProjectBeta(config, async (next) => {
    leaveOut(next.modResults, notTheApp(next.modRequest.projectRoot));
    return next;
  });

module.exports = withWatchCore;
module.exports.leaveOut = leaveOut;
module.exports.notTheApp = notTheApp;
