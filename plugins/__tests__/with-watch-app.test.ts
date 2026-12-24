// The Xcode project the config plugins make for the Apple Watch (PRD-009), from Expo's own template
// and this repository's targets/: the watch app inside the iPhone app, its face inside the watch app
// and not the iPhone app, Core's sources compiled into the watch app and its manifest and tests not, and the
// watch's own privacy manifest named where React Native's `pod install` looks for one.
// Nothing is written into the repository: the project is made in a temporary folder.

import { execFileSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import {
  expo,
  pluginOptions,
  PROJECT_ROOT,
  requireFromRoot,
  type PluginEntry,
} from '../../src/config/__tests__/app-json';

type Plugin = (config: object, options?: unknown) => { mods: { ios: Record<string, Mod> } };
type Mod = (config: object) => Promise<unknown>;

const withWatchApp = requireFromRoot('./plugins/with-watch-app') as Plugin & {
  leaveOut: (project: object, files: string[]) => void;
  coreFiles: (root: string) => string[];
};
const withTargets = requireFromRoot('@bacons/apple-targets/app.plugin.js') as Plugin;

const MOD = 'xcodeProjectBeta2';
const roots: string[] = [];
afterAll(() => roots.forEach((root) => rmSync(root, { recursive: true, force: true })));

function newProject(): { root: string; project: string } {
  const root = mkdtempSync(path.join(os.tmpdir(), 'fourteen-xcode-'));
  roots.push(root);
  const template = execFileSync('tar', [
    '-xzOf',
    path.join(PROJECT_ROOT, 'node_modules/expo/template.tgz'),
    'package/ios/HelloWorld.xcodeproj/project.pbxproj',
  ]).toString();
  mkdirSync(path.join(root, 'ios/Fourteen.xcodeproj'), { recursive: true });
  mkdirSync(path.join(root, 'ios/Fourteen'));
  const project = path.join(root, 'ios/Fourteen.xcodeproj/project.pbxproj');
  writeFileSync(project, template.replaceAll('HelloWorld', 'Fourteen'));
  writeFileSync(path.join(root, 'ios/Fourteen/Info.plist'), '<plist version="1.0"><dict/></plist>');
  cpSync(path.join(PROJECT_ROOT, 'targets'), path.join(root, 'targets'), { recursive: true });
  return { root, project };
}

/** The project file after both plugins, in app.json's order, with app.json's own options. */
async function made(): Promise<string> {
  const { root, project } = newProject();
  const base = { ...expo, _internal: { projectRoot: root } };
  const options = pluginOptions(expo.plugins as readonly PluginEntry[], '@bacons/apple-targets');
  const config = withTargets(withWatchApp(base), options);
  await config.mods.ios[MOD]?.({
    ...config,
    modRequest: {
      projectRoot: root,
      platformProjectRoot: path.join(root, 'ios'),
      platform: 'ios',
      modName: MOD,
      introspect: false,
    },
  });
  return readFileSync(project, 'utf8');
}

/** The project's objects of one kind that hold `text`, each as its block of the file. */
const blocks = (project: string, isa: string, text: string) =>
  [...project.matchAll(/^\t\t\w{24} .*? = \{\n[\s\S]*?^\t\t\};/gm)]
    .map(([block]) => block)
    .filter((block) => block.includes(`isa = ${isa};`) && block.includes(text));

describe('the Xcode project', () => {
  let project = '';
  beforeAll(async () => {
    project = await made();
  }, 60_000);

  it('puts the watch app in the iPhone app’s Watch folder', () => {
    const [copy, ...more] = blocks(project, 'PBXCopyFilesBuildPhase', 'FourteenWatch.app in');
    expect(more).toEqual([]);
    expect(copy).toContain('dstPath = "$(CONTENTS_FOLDER_PATH)/Watch"');
  });

  it('puts the face in the watch app only, and the iPhone’s widgets in the iPhone app only', () => {
    const embedded = (name: string) => {
      const [phase, ...more] = blocks(project, 'PBXCopyFilesBuildPhase', `${name}.appex in`);
      expect(more).toEqual([]);
      const id = /^\t\t(\w{24})/.exec(phase ?? '')?.[1] ?? 'none';
      return blocks(project, 'PBXNativeTarget', `${id} `).map(
        (target) => /\tname = (\w+);/.exec(target)?.[1],
      );
    };
    expect(embedded('FourteenWatchWidgets')).toEqual(['FourteenWatch']);
    expect(embedded('FourteenWidgets')).toEqual(['Fourteen']);
  });

  // Xcode takes a folder with a Package.swift for a package and compiles nothing from it: "cannot find
  // 'AppName' in scope". So Core/Sources is a folder of its own.
  it('gives the watch app Core’s sources as a folder of its own', () => {
    const [folder, ...more] = blocks(
      project,
      'PBXFileSystemSynchronizedRootGroup',
      'watch/Core/Sources',
    );
    expect(more).toEqual([]);
    const id = /^\t\t(\w{24})/.exec(folder ?? '')?.[1] ?? 'none';
    const [watch] = blocks(project, 'PBXNativeTarget', 'name = FourteenWatch;');
    expect(watch?.split('fileSystemSynchronizedGroups')[1]).toContain(id);
    const [targets] = blocks(project, 'PBXGroup', 'name = expo:targets;');
    expect(targets).toContain(id);
  });

  it('leaves everything in Core out of the watch app’s first folder', () => {
    const [left] = blocks(
      project,
      'PBXFileSystemSynchronizedBuildFileExceptionSet',
      '/* FourteenWatch */',
    );
    for (const file of withWatchApp.coreFiles(PROJECT_ROOT)) expect(left).toContain(`${file},`);
    expect(left).toContain('Info.plist,');
    expect(left).not.toContain('Screens/');
  });

  // privacy_manifest_utils.rb adds the iPhone's to an app target whose resources name none; both at
  // once stop the build ("Multiple commands produce ... PrivacyInfo.xcprivacy").
  it('names the watch’s own privacy manifest in its resources, and takes no second from the folder', () => {
    const resources = blocks(
      project,
      'PBXResourcesBuildPhase',
      'PrivacyInfo.xcprivacy in Resources',
    );
    expect(resources).toHaveLength(1);
    const phase = /^\t\t(\w{24})/.exec(resources[0] ?? '')?.[1] ?? 'none';
    const [owner] = blocks(project, 'PBXNativeTarget', `${phase} `);
    expect(owner).toContain('name = FourteenWatch;');
    expect(project).toMatch(/isa = PBXFileReference;[^}]*path = watch\/PrivacyInfo\.xcprivacy;/);
    const [left] = blocks(
      project,
      'PBXFileSystemSynchronizedBuildFileExceptionSet',
      '/* FourteenWatch */',
    );
    expect(left).toContain('PrivacyInfo.xcprivacy,');
  });

  // What Xcode generates wins over the Info.plist, and the cloud builder writes the build number only
  // there: with generating on, the watch app would stay at 1, which Apple refuses.
  it('gives all three targets the app’s version, and takes their Info.plist as written', () => {
    const settings = blocks(project, 'XCBuildConfiguration', 'com.automatos.fourteen');
    expect(settings).toHaveLength(6);
    for (const block of settings) {
      expect(block).toContain(`MARKETING_VERSION = ${expo.version};`);
      expect(block).toContain('GENERATE_INFOPLIST_FILE = NO;');
    }
  });
});

describe('React Native’s pod install', () => {
  // The day it stops, or looks elsewhere, the second half of the plugin has no reason left.
  it('still adds the iPhone’s manifest to every app target whose resources name none', () => {
    const script = readFileSync(
      path.join(
        PROJECT_ROOT,
        'node_modules/react-native/scripts/cocoapods/privacy_manifest_utils.rb',
      ),
      'utf8',
    );
    expect(script).toContain('t.symbol_type == :application');
    expect(script).toContain('target.resources_build_phase.files_references.any?');
  });
});

describe('with-watch-app', () => {
  it('names the manifest, every source and every test of Core', () => {
    const files = withWatchApp.coreFiles(PROJECT_ROOT);
    expect(files).toEqual(
      expect.arrayContaining([
        'Core/Package.swift',
        'Core/Sources/FourteenCore/AppName.swift',
        'Core/Tests/FourteenCoreTests/AppNameTests.swift',
        // a link to a file of another folder is one of them too
        'Core/Tests/FourteenCoreTests/Link/FakeWire.swift',
      ]),
    );
  });

  it('stops the build when there is no watch target', () => {
    const empty = { rootObject: { props: { targets: [] } } };
    expect(() => withWatchApp.leaveOut(empty, [])).toThrow(/no watch target/);
  });
});
