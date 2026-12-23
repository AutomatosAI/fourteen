// Config plugin: finishes the watch app @bacons/apple-targets makes, in three ways.
//
// 1. The app compiles Core's sources. The library gives a target its whole folder (an Xcode
//    synchronised folder), so every Swift file under targets/watch would be compiled into the watch
//    app. But Core/ is also a Swift package, so that its logic can be tested without a Mac, and Xcode
//    takes a folder with a Package.swift in it for a package and compiles nothing from it. So
//    Core/Sources is given to the watch app as a folder of its own, and everything in Core/ is named as
//    left out of the first: were Xcode to look inside one day, nothing would be compiled twice, and
//    Package.swift and Tests/, which do not compile in an app, would stay out. The app and `swift test`
//    compile the same files.
//
// 2. The watch app keeps its own privacy manifest. During `pod install` React Native adds the iPhone
//    app's PrivacyInfo.xcprivacy to every app target whose resources name none
//    (react-native/scripts/cocoapods/privacy_manifest_utils.rb), and it cannot see one that comes with a
//    synchronised folder. The watch app then has two, and Xcode stops: "Multiple commands produce".
//    So the watch's own is named in its resources, and left out of what the folder brings.
//
// 3. Every target's Info.plist is the whole of it. The cloud builder writes the build number there
//    (docs/native-modules.md, Apple Watch), but the library has Xcode generate one too
//    (GENERATE_INFOPLIST_FILE), and what is generated wins over the file: the iPhone app would carry the
//    real number and the watch app 1, which Apple refuses (90379). Taking CURRENT_PROJECT_VERSION away
//    leaves no number at all. So generating is off for all three targets, the iPhone's widget too, as it
//    is for the iPhone app, and each Info.plist holds every key.
//
// Order: listed BEFORE @bacons/apple-targets in app.json. A mod registered earlier runs later, and
// this one needs the target the library makes. With no watch target it stops the build: a silent miss
// would come back as a compile error that names neither.

const fs = require('node:fs');
const path = require('node:path');

const { PBXFileSystemSynchronizedRootGroup } = require('@bacons/xcode');
const { withXcodeProjectBeta } = require('@bacons/apple-targets/build/with-bacons-xcode');

const WATCH_DIR = 'targets/watch';
const CORE_DIR = 'Core';
const PRIVACY_FILE = 'PrivacyInfo.xcprivacy';

/** Every file under `dir`, relative to `base`, with forward slashes. */
function filesUnder(dir, base) {
  if (!fs.existsSync(dir)) return [];
  return fs
    .readdirSync(dir, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile() || entry.isSymbolicLink())
    .map((entry) => path.relative(base, path.join(entry.parentPath, entry.name)))
    .map((file) => file.split(path.sep).join('/'));
}

/** Every file of the Core package, relative to targets/watch. */
function coreFiles(projectRoot) {
  const watch = path.join(projectRoot, WATCH_DIR);
  const inCore = (folder) => filesUnder(path.join(watch, CORE_DIR, folder), watch);
  return [`${CORE_DIR}/Package.swift`, ...inCore('Sources'), ...inCore('Tests')].sort();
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

/** The project's group that holds the folders of targets/. */
function targetsGroup(project, folder) {
  const group = project.rootObject.props.mainGroup
    .getChildGroups()
    .find((one) => one.props.children.includes(folder));
  if (!group) throw new Error('with-watch-app: the watch folder is in no group of the project.');
  return group;
}

/** Gives the watch app Core/Sources as a folder of its own, once. */
function compileCore(project) {
  const { target, folder } = watchAppIn(project);
  const group = targetsGroup(project, folder);
  const sources = `${path.basename(WATCH_DIR)}/${CORE_DIR}/Sources`;
  if (group.props.children.some((child) => child.props.path === sources)) return;
  const core = PBXFileSystemSynchronizedRootGroup.create(project, {
    path: sources,
    exceptions: [],
    explicitFileTypes: {},
    explicitFolders: [],
    sourceTree: '<group>',
  });
  group.props.children.push(core);
  target.props.fileSystemSynchronizedGroups.push(core);
}

/** Names the watch's own privacy manifest in its resources, once, in place of the folder's copy. */
function nameThePrivacyFile(project) {
  const { target, folder } = watchAppIn(project);
  const group = targetsGroup(project, folder);
  const file = `${path.basename(WATCH_DIR)}/${PRIVACY_FILE}`;
  const reference =
    group.props.children.find((child) => child.props.path === file) ??
    group.createFile({ path: file, sourceTree: '<group>', lastKnownFileType: 'text.xml' });
  target.getResourcesBuildPhase().ensureFile({ fileRef: reference });
}

/** Has every target of targets/ take its Info.plist as written, its build number with it. */
function plistAsWritten(project) {
  project.rootObject.props.targets
    .filter((target) => target.props.fileSystemSynchronizedGroups?.length > 0)
    .forEach((target) => target.setBuildSetting('GENERATE_INFOPLIST_FILE', 'NO'));
}

const withWatchApp = (config) =>
  withXcodeProjectBeta(config, async (next) => {
    const project = next.modResults;
    leaveOut(project, [...coreFiles(next.modRequest.projectRoot), PRIVACY_FILE]);
    compileCore(project);
    nameThePrivacyFile(project);
    plistAsWritten(project);
    return next;
  });

module.exports = withWatchApp;
module.exports.leaveOut = leaveOut;
module.exports.coreFiles = coreFiles;
