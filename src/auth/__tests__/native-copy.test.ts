// The sign-in's native copy (app standard 15.1; PRD-003 US-311). @clerk/expo ships a native
// module, ClerkExpo, and ClerkProvider hands it the client token at start-up. On Android it wrote
// the token into its own SharedPreferences ("clerk_preferences", DEVICE_TOKEN); on iPhone it hands
// it to Clerk's iOS SDK (ClerkKit), which keeps its own keychain items. Both are outside the
// keychain registry (src/storage/secure-registry.ts) that Sign out, an ended session and Delete
// all my data clear, and the module's sign-out is fire-and-forget, so offline the copy stayed with
// a live session and the next launch's ClerkProvider read the native session back and made it
// active again: a person who had left was signed back in.
//
// Fourteen uses none of the module's features (no native sign-in screens, no Google sign-in;
// email codes run in JavaScript and passkeys are their own package), so the module is linked on
// neither phone (package.json expo.autolinking.android.exclude and .ios.exclude). With no module,
// ClerkProvider finds none and never configures it: the only copy of the token is the registry's,
// which every way of leaving deletes (src/session/__tests__/leave.test.ts). The last block proves
// from the package's own code that the JavaScript this app runs copes with the module missing:
// every file reachable from the entry the app imports (dist/index.js, resolved for iOS as Metro
// resolves it) asks for the module only with TurboModuleRegistry.get, and touches it only behind
// a null check.

import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';

import { describe, expect, it } from 'vitest';

import { PROJECT_ROOT, requireFromRoot } from '../../config/__tests__/app-json';

const CLERK = '@clerk/expo';
const PASSKEYS = '@clerk/expo-passkeys';
const CLERK_ROOT = path.dirname(requireFromRoot.resolve(`${CLERK}/package.json`));

function autolinking(args: readonly string[]): unknown {
  const cli = requireFromRoot.resolve('expo-modules-autolinking/bin/expo-modules-autolinking.js');
  const out = execFileSync(process.execPath, [cli, ...args, '--json'], {
    cwd: PROJECT_ROOT,
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'ignore'],
  });
  return JSON.parse(out);
}

/** What a build links: React Native modules (react-native-config) and Expo modules. */
function links(platform: 'android' | 'ios'): string[] {
  const native = autolinking(['react-native-config', '--platform', platform]) as {
    dependencies: Record<string, unknown>;
  };
  return [
    ...Object.keys(native.dependencies),
    ...expoModules(platform === 'ios' ? 'apple' : 'android'),
  ];
}

function expoModules(platform: 'android' | 'apple'): string[] {
  const resolved = autolinking(['resolve', '--platform', platform]) as {
    modules: { packageName: string }[];
  };
  return resolved.modules.map((module) => module.packageName);
}

function clerkFile(relative: string): string {
  return readFileSync(path.join(CLERK_ROOT, relative), 'utf8');
}

type AutolinkingOptions = { exclude?: string[] };

function autolinkingOptions(): Record<string, AutolinkingOptions | undefined> {
  const pkg = JSON.parse(readFileSync(path.join(PROJECT_ROOT, 'package.json'), 'utf8')) as {
    expo?: { autolinking?: Record<string, AutolinkingOptions | undefined> };
  };
  return pkg.expo?.autolinking ?? {};
}

// Metro on iOS: a platform file first, then a native one, then the plain file.
const IOS_EXTENSIONS = ['.ios.js', '.native.js', '.js'];
const RELATIVE_REQUIRE = /require\("(\.[^"]+)"\)/g;

function resolveForIos(from: string, request: string): string | null {
  const base = path.resolve(path.dirname(from), request);
  if (existsSync(base) && statSync(base).isFile()) return base.endsWith('.js') ? base : null;
  const candidates = [
    ...IOS_EXTENSIONS.map((extension) => `${base}${extension}`),
    ...IOS_EXTENSIONS.map((extension) => path.join(base, `index${extension}`)),
  ];
  const found = candidates.find((candidate) => existsSync(candidate));
  if (found === undefined) throw new Error(`cannot resolve ${request} from ${from}`);
  return found;
}

/** Every file of the package reachable from its entry by relative require, as iOS loads them. */
function reachableFromEntry(): ReadonlyMap<string, string> {
  const files = new Map<string, string>();
  const visit = (file: string) => {
    if (files.has(file)) return;
    const text = readFileSync(file, 'utf8');
    files.set(file, text);
    for (const [, request] of text.matchAll(RELATIVE_REQUIRE)) {
      const next = resolveForIos(file, request ?? '');
      if (next !== null) visit(next);
    }
  };
  visit(path.join(CLERK_ROOT, 'dist/index.js'));
  return new Map([...files].map(([file, text]) => [path.relative(CLERK_ROOT, file), text]));
}

/** What would throw, or reach a native module, when the module is not linked. */
const NATIVE_REACH =
  /TurboModuleRegistry|NativeModules\b|requireNativeModule|requireNativeComponent|codegenNativeComponent|NativeEventEmitter/;

describe('the sign-in keeps no native copy of its token on either phone (US-311)', () => {
  it('package.json keeps @clerk/expo out of Android and iOS autolinking', () => {
    const options = autolinkingOptions();
    expect(options.android?.exclude).toEqual([CLERK]);
    expect(options.ios?.exclude).toEqual([CLERK]);
  });

  it('Expo’s autolinking links it on neither phone, and links the passkeys on both', () => {
    const android = links('android');
    const ios = links('ios');
    expect(android).not.toContain(CLERK);
    expect(ios).not.toContain(CLERK);
    expect(android).toContain(PASSKEYS);
    expect(ios).toContain(PASSKEYS);
  }, 120_000);

  it('the module is linked as a React Native module on Android and an Expo module on iOS', () => {
    expect(clerkFile('react-native.config.js')).toContain('expo.modules.clerk.ClerkPackage');
    expect(JSON.parse(clerkFile('expo-module.config.json'))).toEqual({ platforms: ['apple'] });
  });

  it('the copies it would keep are the ones this excludes', () => {
    const android = clerkFile('android/src/main/java/expo/modules/clerk/ClerkExpoModule.kt');
    expect(android).toContain('getSharedPreferences("clerk_preferences"');
    expect(android).toContain('putString("DEVICE_TOKEN", bearerToken)');
    const ios = clerkFile('ios/ClerkViewFactory.swift');
    expect(ios).toContain('func configure(publishableKey: String, bearerToken: String? = nil)');
    expect(ios).toContain('Clerk.clearAllKeychainItems()');
  });

  // The pods the iOS module brings (ClerkExpo, and ClerkGoogleSignIn with Google Sign-In) were why
  // app.json carried extraPods; with the module left out no podspec in node_modules asks for them.
  it('no podspec the iOS app still links pulls in Google Sign-In', () => {
    const iosPods = autolinking(['resolve', '--platform', 'apple']) as {
      modules: { pods: { podName: string }[] }[];
    };
    const pods = iosPods.modules.flatMap((module) => module.pods.map((pod) => pod.podName));
    expect(pods).not.toContain('ClerkExpo');
    expect(pods).not.toContain('ClerkGoogleSignIn');
    expect(clerkFile('ios/ClerkGoogleSignIn.podspec')).toContain("s.dependency 'GoogleSignIn'");
  }, 120_000);
});

const THROWING_ASK = /(getEnforcing|requireNativeModule|requireNativeComponent)\(["']/;

describe('the JavaScript copes with the module missing (US-311)', () => {
  const reachable = reachableFromEntry();
  const touching = [...reachable].filter(([, text]) => NATIVE_REACH.test(text));

  it('only three files the app loads reach a native module at all', () => {
    expect(touching.map(([file]) => file).sort()).toEqual([
      'dist/hooks/useNativeAuthEvents.js',
      'dist/provider/ClerkProvider.js',
      'dist/specs/NativeClerkModule.js',
    ]);
  });

  it('the spec asks with TurboModuleRegistry.get, which answers null when absent', () => {
    const spec = reachable.get('dist/specs/NativeClerkModule.js') ?? '';
    expect(spec).toContain('TurboModuleRegistry.get("ClerkExpo")');
    expect(spec).not.toContain('getEnforcing');
  });

  // a call with a module's name; ClerkProvider's own error text names getEnforcing(...) only to
  // recognise that failure
  it('nothing the app loads asks for a module in a way that throws', () => {
    const throwing = [...reachable]
      .filter(([, text]) => THROWING_ASK.test(text))
      .map(([file]) => file);
    expect(throwing).toEqual([]);
  });

  it('ClerkProvider calls the module only behind a null check, each method it calls', () => {
    const provider = reachable.get('dist/provider/ClerkProvider.js') ?? '';
    const called = [...provider.matchAll(/await ClerkExpo\.(\w+)\(|void ClerkExpo\.(\w+)\(/g)].map(
      (match) => match[1] ?? match[2],
    );
    expect(new Set(called)).toEqual(
      new Set(['configure', 'getSession', 'getClientToken', 'signOut']),
    );
    for (const method of called) {
      expect(provider).toContain(`ClerkExpo == null ? void 0 : ClerkExpo.${method}`);
    }
  });

  it('the native auth events listen only when the module is there', () => {
    const events = reachable.get('dist/hooks/useNativeAuthEvents.js') ?? '';
    expect(events).toContain(
      'if (!import_native_module.isNativeSupported || !import_native_module.ClerkExpoModule)',
    );
  });

  it('the module loader the events read catches a failure and answers null', () => {
    const loader = reachable.get('dist/utils/native-module.js') ?? '';
    expect(loader).toMatch(/try \{\s*return import_NativeClerkModule\.default;\s*\} catch/);
  });
});
