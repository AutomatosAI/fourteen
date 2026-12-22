// .github/workflows/native-compile.yml (PRD-003 US-310): the app compiled natively on GitHub's
// runners before an EAS build is paid for. Held here: it starts only by hand, reads the
// repository and nothing more, holds no secret, signs nothing, keeps nothing and ships nothing,
// and each job has a time limit. Its actions' pins are workflow-pins.test.ts's.

import { readFileSync } from 'node:fs';
import path from 'node:path';

import { describe, expect, it } from 'vitest';
import { parse } from 'yaml';

import { PROJECT_ROOT } from './app-json';

type Step = { name?: string; uses?: string; run?: string; 'working-directory'?: string };
type Job = { if?: string; 'runs-on': string; 'timeout-minutes'?: number; steps: Step[] };
type Workflow = {
  on: unknown;
  permissions: unknown;
  env: Record<string, string>;
  jobs: Record<string, Job>;
};

const text = readFileSync(path.join(PROJECT_ROOT, '.github/workflows/native-compile.yml'), 'utf8');
const workflow = parse(text) as Workflow;
const runs = Object.values(workflow.jobs).flatMap((job) => job.steps.map((step) => step.run ?? ''));
const ciEnv = (
  parse(readFileSync(path.join(PROJECT_ROOT, '.github/workflows/ci.yml'), 'utf8')) as Workflow
).env;

describe('Native compile (US-310)', () => {
  it('starts only by hand (the button, or its label put on a pull request), and reads only', () => {
    expect(workflow.on).toEqual({ workflow_dispatch: null, pull_request: { types: ['labeled'] } });
    for (const job of Object.values(workflow.jobs)) {
      expect(job.if).toBe(
        "github.event_name == 'workflow_dispatch' || (github.event.label.name == 'native-compile' && github.event.pull_request.head.repo.full_name == github.repository)",
      );
    }
    expect(workflow.permissions).toEqual({ contents: 'read' });
  });

  it('holds no secret: the placeholders ci.yml uses, nothing from the secrets store', () => {
    expect(text).not.toMatch(/secrets\.|GITHUB_TOKEN|EXPO_TOKEN/);
    expect(workflow.env).toMatchObject(ciEnv);
  });

  it('signs nothing, keeps nothing and ships nothing', () => {
    expect(text).not.toMatch(
      /upload-artifact|eas-cli|expo-github-action|\beas\s|fastlane|keystore/i,
    );
    const ios = runs.find((run) => run.includes('xcodebuild -workspace')) ?? '';
    expect(ios).toContain('CODE_SIGNING_ALLOWED=NO');
    // PRD-009 changed this: `-sdk iphonesimulator` gave the watch app inside the iPhone app the
    // iPhone's SDK, so the destination alone names the simulator now.
    expect(ios).toContain("-destination 'generic/platform=iOS Simulator'");
    expect(ios).not.toContain('-sdk');
    expect(runs.some((run) => run.includes(':app:assembleRelease'))).toBe(true);
  });

  it('compiles both phones from a clean install, each job with a time limit', () => {
    expect(Object.keys(workflow.jobs).sort()).toEqual(['android', 'ios', 'watch-core']);
    for (const [name, job] of Object.entries(workflow.jobs)) {
      expect(job['timeout-minutes']).toBeGreaterThan(0);
      if (name === 'watch-core') continue; // Swift only: it installs nothing
      expect(job.steps.some((step) => step.run === 'npm ci --ignore-scripts')).toBe(true);
    }
    expect(runs).toContain('npx expo prebuild --platform ios --no-install');
    expect(runs).toContain('npx expo prebuild --platform android --no-install');
  });

  it('uses Xcode 26 (DeclaredAgeRange is only in the iOS 26 SDK)', () => {
    expect(workflow.jobs.ios?.['runs-on']).toBe('macos-15');
    expect(runs).toContain('sudo xcode-select -s /Applications/Xcode_26.0.1.app');
  });

  // No SwiftUI, WatchKit or HealthKit exists on Linux, so logic that reaches for one fails here.
  it('tests the watch’s own logic on Linux', () => {
    const job = workflow.jobs['watch-core'];
    expect(job?.['runs-on']).toBe('ubuntu-24.04');
    expect(job?.steps.map((step) => step.run).filter(Boolean)).toEqual([
      'swift test --package-path targets/watch/Core',
    ]);
  });

  // Xcode 26.0.1 refuses the watch's icon with no watchOS simulator of its own age beside it, and the
  // cloud builder has the same Xcode: both run the one script, after prebuild has drawn the icon.
  it('readies Xcode for the watch’s icon here and on the cloud builder, with one script', () => {
    const command = 'bash scripts/watch-simulator.sh';
    expect(runs.indexOf(command)).toBeGreaterThan(
      runs.findIndex((run) => run.includes('prebuild')),
    );
    const pkg = JSON.parse(readFileSync(path.join(PROJECT_ROOT, 'package.json'), 'utf8')) as {
      scripts: Record<string, string>;
    };
    expect(pkg.scripts['eas-build-post-install']).toBe(command);
    const script = readFileSync(path.join(PROJECT_ROOT, 'scripts/watch-simulator.sh'), 'utf8');
    expect(script.indexOf('if compiles watchos')).toBeLessThan(script.indexOf('-downloadPlatform'));
  });

  // The number goes in as the cloud builder writes it, and every bundle must come out with it.
  it('numbers every target, then checks the watch app inside the iPhone app and scans both', () => {
    const ios = (workflow.jobs.ios?.steps ?? []).map((step) => step.run ?? '');
    const compile = ios.findIndex((run) => run.includes('xcodebuild -workspace'));
    for (const folder of [
      'ios/Fourteen',
      'targets/widget',
      'targets/watch',
      'targets/watch-widgets',
    ]) {
      expect(ios[compile - 1]).toContain(folder);
    }
    expect(ios[compile - 1]).toContain('CFBundleVersion -string 4242');
    expect(ios[compile + 1]).toMatch(/check-watch-app\.mjs .*Fourteen\.app --build 4242$/);
    expect(ios[compile + 2]).toContain('scan-ipa.mjs "$app"\n');
    expect(ios[compile + 2]).toContain('scan-ipa.mjs "$app/Watch/FourteenWatch.app"');
    expect(ios).toHaveLength(compile + 3);
  });

  it('holds the Android job to Java 17 on a named runner (Gradle 8 does not run on Java 25)', () => {
    expect(workflow.jobs.android?.['runs-on']).toBe('ubuntu-24.04');
    const gradle = runs.filter((run) => run.includes('gradlew'));
    expect(gradle).toHaveLength(1);
    expect(gradle[0]).toMatch(/^JAVA_HOME="\$\{JAVA_HOME_17_X64:\?\}" \.\/gradlew /);
  });

  // The scan takes the server address and the key from the same variables the bundle was made with
  // (scripts/release/scan-apk.mjs), so the step names no value, and nothing lets it fail quietly.
  it('scans the APK it has just compiled, with the placeholders, and fails with the scan', () => {
    const steps = workflow.jobs.android?.steps ?? [];
    const compile = steps.findIndex((step) => step.run?.includes(':app:assembleRelease'));
    expect(steps[compile + 1]).toEqual({
      name: 'Scan the APK',
      run: 'node scripts/release/scan-apk.mjs android/app/build/outputs/apk/release/app-release.apk',
    });
    expect(steps).toHaveLength(compile + 2);
    expect(Object.keys(workflow.env)).toEqual(
      expect.arrayContaining(['EXPO_PUBLIC_SERVER_URL', 'EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY']),
    );
    expect(text).not.toMatch(/continue-on-error|\|\| true/);
  });
});
