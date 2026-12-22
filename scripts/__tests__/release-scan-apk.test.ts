// The Android release-binary scan (scripts/release/scan-apk.mjs), on synthetic builds
// (release-scan-apk-fixtures.ts): APKs with an Android binary XML manifest, AABs with aapt2's
// protobuf manifest, 64- and 32-bit ELF libraries stored or deflated at chosen offsets, planted
// secret shapes and a JS bundle holding the build values. Nothing needs Gradle, aapt or a phone.
// The expectations are read from app.json and docs/release/android-permissions.json at run time,
// as the script reads them.

import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import { afterAll, describe, expect, it } from 'vitest';

import {
  a,
  type Attr,
  axml,
  dataOffset,
  el,
  type Element,
  elf,
  FAKE,
  IDS,
  protoManifest,
  zip,
  type ZipEntry,
} from './release-scan-apk-fixtures';
import {
  CHUNK_BYTES,
  elfInfo,
  findSecrets,
  listEntries,
  loadExpectations,
  parseBinaryXml,
  parseProtoXml,
  run,
} from '../release/scan-apk.mjs';

const ROOT = path.join(__dirname, '..', '..');
const SCRIPT = path.join(ROOT, 'scripts', 'release', 'scan-apk.mjs');
const readJson = (rel: string) => JSON.parse(readFileSync(path.join(ROOT, rel), 'utf8'));
const expo = readJson('app.json').expo;
const PACKAGE: string = expo.android.package;
const TARGET_SDK: number = expo.plugins.find(
  (plugin: unknown) => Array.isArray(plugin) && plugin[0] === 'expo-build-properties',
)[1].android.targetSdkVersion;
const policy = readJson('docs/release/android-permissions.json');
const ALLOWED: string[] = policy.allowed.map((entry: { name: string }) => entry.name);
const DENIED: { name: string; why: string } = policy.denied[0];
const OWN = `${PACKAGE}.DYNAMIC_RECEIVER_NOT_EXPORTED_PERMISSION`;
const SERVER = 'https://fourteen.example.test';
const PK = ['pk', 'test', 'ZXhhbXBsZS5jbGVyay5hY2NvdW50cy5kZXYk'].join('_');

const scratch = mkdtempSync(path.join(os.tmpdir(), 'release-scan-apk-'));
afterAll(() => rmSync(scratch, { recursive: true, force: true }));
let fileCount = 0;

function writeArchive(bytes: Buffer, extension = 'apk'): string {
  fileCount += 1;
  const dir = path.join(scratch, `case-${fileCount}`);
  mkdirSync(dir, { recursive: true });
  const file = path.join(dir, `app.${extension}`);
  writeFileSync(file, bytes);
  return file;
}

// ── Builds ─────────────────────────────────────────────────────────────────────────────────

type Parts = {
  pkg?: string;
  uses?: readonly string[];
  tag?: string;
  defines?: readonly string[];
  sdk?: readonly Attr[] | null;
  app?: readonly Attr[] | null;
};

function manifest(parts: Parts = {}): Element {
  const tag = parts.tag ?? 'uses-permission';
  const uses = (parts.uses ?? [...ALLOWED, OWN]).map((name) => el(tag, [a('name', name)]));
  const defines = (parts.defines ?? [OWN]).map((name) =>
    el('permission', [a('name', name), a('protectionLevel', 'signature')]),
  );
  const sdkAttrs = parts.sdk ?? [a('minSdkVersion', 26), a('targetSdkVersion', TARGET_SDK)];
  const appAttrs = parts.app ?? [a('allowBackup', false), a('label', '@string/app_name')];
  const activity = el('activity', [a('name', '.MainActivity'), a('exported', true)]);
  return el(
    'manifest',
    [{ name: 'package', value: parts.pkg ?? PACKAGE }, a('versionCode', 1)],
    [
      ...(parts.sdk === null ? [] : [el('uses-sdk', sdkAttrs)]),
      ...uses,
      ...defines,
      ...(parts.app === null ? [] : [el('application', appAttrs, [activity])]),
    ],
  );
}

type Build = {
  manifest?: Element;
  utf16?: boolean;
  stripNames?: boolean;
  libs?: readonly ZipEntry[];
  extra?: readonly ZipEntry[];
  bundle?: string | null;
};

const BUNDLE = `\xc6\x1f\xbc\x03hermes\0${SERVER}\0${PK}\0https://reactnative.dev\0`;
const DEX = Buffer.from('dex\n035\0 class Lcom/automatos/fourteen/MainActivity; ', 'latin1');

function apkLibs(): ZipEntry[] {
  return [
    { name: 'lib/arm64-v8a/libapp.so', data: elf(64, [16384, 16384]), align: 16384 },
    { name: 'lib/x86_64/libapp.so', data: elf(64, [65536]), deflate: true },
    { name: 'lib/armeabi-v7a/libapp.so', data: elf(32, [4096]), align: 4096 },
  ];
}

function apkEntries(build: Build = {}): ZipEntry[] {
  const options = { utf16: build.utf16, stripNames: build.stripNames };
  const bundle = build.bundle === undefined ? BUNDLE : build.bundle;
  return [
    {
      name: 'AndroidManifest.xml',
      data: axml(build.manifest ?? manifest(), options),
      deflate: true,
    },
    { name: 'classes.dex', data: DEX, deflate: true },
    { name: 'resources.arsc', data: Buffer.from(`res ${FAKE.firebase()} `, 'utf16le') },
    { name: 'res/', data: Buffer.alloc(0) },
    ...(bundle === null
      ? []
      : [
          {
            name: 'assets/index.android.bundle',
            data: Buffer.from(bundle, 'latin1'),
            deflate: true,
          },
        ]),
    ...(build.libs ?? apkLibs()),
    ...(build.extra ?? []),
  ];
}

const apk = (build: Build = {}) => writeArchive(zip(apkEntries(build)));

function aab(build: Build = {}): string {
  const libs = build.libs ?? [
    { name: 'base/lib/arm64-v8a/libapp.so', data: elf(64, [16384]), shift: 3 },
    { name: 'base/lib/armeabi-v7a/libapp.so', data: elf(32, [4096]), deflate: true },
  ];
  const root = build.manifest ?? manifest();
  return writeArchive(
    zip([
      { name: 'BundleConfig.pb', data: Buffer.from([0x0a, 0x00]) },
      {
        name: 'base/manifest/AndroidManifest.xml',
        data: protoManifest(root, { stripNames: build.stripNames }),
        deflate: true,
      },
      { name: 'base/dex/classes.dex', data: DEX, deflate: true },
      { name: 'base/assets/index.android.bundle', data: Buffer.from(BUNDLE, 'latin1') },
      ...libs,
      ...(build.extra ?? []),
    ]),
    'aab',
  );
}

async function scan(args: readonly string[], env: Record<string, string | undefined> = {}) {
  const out: string[] = [];
  const err: string[] = [];
  const code = await run(args, {
    out: (line) => out.push(line),
    err: (line) => err.push(line),
    env,
  });
  return { code, out: out.join('\n'), err: err.join('\n') };
}

const withValues = (file: string) => [file, '--server-url', SERVER, '--publishable-key', PK];
const lineOf = (out: string, check: string) =>
  out.split('\n').find((line) => line.startsWith(`${check}: `)) ?? '';
const CHECKS = [
  'manifest',
  'permissions',
  'package',
  'targetSdk',
  'application',
  '16 KB pages',
  'secrets',
  'build values',
];

// ── A clean APK ────────────────────────────────────────────────────────────────────────────

describe('scan-apk.mjs on a clean APK', () => {
  it('passes every check and says what it read', async () => {
    const result = await scan(withValues(apk()));
    expect(result.err).toBe('');
    expect(result.code).toBe(0);
    for (const check of CHECKS) expect(lineOf(result.out, check), check).toMatch(/: PASS /);
    expect(lineOf(result.out, 'manifest')).toContain('Android binary XML');
    expect(lineOf(result.out, 'permissions')).toContain(
      `${ALLOWED.length + 1} permissions: ${ALLOWED.length} on the allowed list, 1 the app's own`,
    );
    expect(result.out).toContain(`  ${OWN}: the app's own (defined in this manifest)`);
    expect(lineOf(result.out, 'package')).toBe(`package: PASS ${PACKAGE}`);
    expect(lineOf(result.out, 'targetSdk')).toBe(`targetSdk: PASS ${TARGET_SDK}`);
    expect(lineOf(result.out, 'application')).toBe(
      'application: PASS android:debuggable not set; android:usesCleartextTraffic not set; android:allowBackup false; no android:networkSecurityConfig',
    );
    expect(lineOf(result.out, '16 KB pages')).toBe(
      '16 KB pages: PASS 2 64-bit libraries (arm64-v8a, x86_64), smallest p_align 16384; 1 stored (offsets checked), 1 compressed',
    );
    expect(result.out).toContain(
      '  32-bit, reported not required: 1 in armeabi-v7a, smallest p_align 4096',
    );
    expect(result.out).toContain('resources.arsc: a Firebase Web API key (AIza)');
    expect(result.out).not.toContain(FAKE.firebase());
    expect(lineOf(result.out, 'build values')).toBe(
      'build values: PASS server URL present; publishable key present',
    );
    expect(result.out).toMatch(/^PASS: every check passed\.$/m);
  });

  it('reads the values from EXPO_PUBLIC_* when no flag is given; a flag wins', async () => {
    const env = { EXPO_PUBLIC_SERVER_URL: SERVER, EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY: PK };
    const file = apk();
    const fromEnv = await scan([file], env);
    expect(fromEnv.code).toBe(0);
    expect(fromEnv.out).toContain(
      'server URL from EXPO_PUBLIC_SERVER_URL, publishable key from EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY',
    );
    const flagWins = await scan([file, '--server-url', 'https://other.example.test'], env);
    expect(flagWins.code).toBe(1);
    expect(flagWins.out).toContain('server URL from the flag');
  });

  it('matches a server URL given with a trailing slash; a blank variable is not given', async () => {
    const result = await scan([apk(), '--server-url', `${SERVER}/`, '--publishable-key', PK]);
    expect(result.code).toBe(0);
    const blank = await scan([apk()], { EXPO_PUBLIC_SERVER_URL: ' ' });
    expect(blank.out).toContain('server URL not given');
  });

  it('reads a UTF-16 string pool', async () => {
    const result = await scan(withValues(apk({ utf16: true })));
    expect(result.code).toBe(0);
    expect(lineOf(result.out, 'package')).toBe(`package: PASS ${PACKAGE}`);
  });

  it('reads attributes by resource id when a release build strips their names', async () => {
    const bytes = axml(manifest(), { stripNames: true });
    const application = parseBinaryXml(bytes).find((element) => element.name === 'application');
    expect(application?.attrs.map((attr) => attr.name)).toEqual(['', 'label']);
    expect(application?.attrs[0]).toMatchObject({ id: IDS.allowBackup, value: false });
    const result = await scan(withValues(apk({ stripNames: true })));
    expect(result.code).toBe(0);
    expect(result.out).toContain(`  ${OWN}: the app's own`);
    const failing = manifest({ uses: [...ALLOWED, DENIED.name], app: [a('allowBackup', true)] });
    const stripped = await scan(withValues(apk({ manifest: failing, stripNames: true })));
    expect(stripped.code).toBe(1);
    expect(stripped.out).toContain('android:allowBackup true');
    expect(stripped.out).toContain(`${DENIED.name}: denied`);
  });
});

// ── The build values ───────────────────────────────────────────────────────────────────────

describe('build values', () => {
  it('fails "not checked" without values, and prints the key shape it saw as info only', async () => {
    const result = await scan([apk()]);
    expect(result.code).toBe(1);
    expect(lineOf(result.out, 'build values')).toBe(
      'build values: FAIL server URL not checked: give --server-url and --publishable-key; publishable key not checked: give --server-url and --publishable-key',
    );
    expect(result.out).toContain('  info, shape only: pk_test_ shape seen in the bundle');
    expect(result.err).toContain('FAIL: 1 check(s) failed: build values.');
  });

  it('fails a value that is not in the bundle, and a build with no bundle', async () => {
    const other = ['pk', 'live', 'b3RoZXIuY2xlcmsuYWNjb3VudHMuZGV2JA'].join('_');
    const result = await scan([
      apk(),
      '--server-url',
      'https://x.example.test',
      '--publishable-key',
      other,
    ]);
    expect(result.code).toBe(1);
    expect(lineOf(result.out, 'build values')).toBe(
      'build values: FAIL server URL not in assets/index.android.bundle; publishable key not in assets/index.android.bundle',
    );
    const none = await scan(withValues(apk({ bundle: null })));
    expect(lineOf(none.out, 'build values')).toBe(
      'build values: FAIL no assets/index.android.bundle',
    );
  });
});

// ── The manifest's checks ──────────────────────────────────────────────────────────────────

describe('permissions', () => {
  it('fails a denied permission with its reason from android-permissions.json', async () => {
    const result = await scan(
      withValues(apk({ manifest: manifest({ uses: [...ALLOWED, DENIED.name] }) })),
    );
    expect(result.code).toBe(1);
    expect(lineOf(result.out, 'permissions')).toBe(
      `permissions: FAIL 1 of ${ALLOWED.length + 1} permissions`,
    );
    expect(result.out).toContain(`  ${DENIED.name}: denied: ${DENIED.why}`);
  });

  it('fails a permission on neither list, and says how to settle it', async () => {
    const uses = [...ALLOWED, 'android.permission.BLUETOOTH_CONNECT'];
    const result = await scan(withValues(apk({ manifest: manifest({ uses }) })));
    expect(result.code).toBe(1);
    expect(result.out).toContain(
      '  android.permission.BLUETOOTH_CONNECT: not on the allowed list: block it in app.json or add it to android-permissions.json with its reason',
    );
  });

  it('reads <uses-permission-sdk-23> too', async () => {
    const parts = { uses: [DENIED.name], tag: 'uses-permission-sdk-23' };
    const result = await scan(withValues(apk({ manifest: manifest(parts) })));
    expect(result.code).toBe(1);
    expect(result.out).toContain(`  ${DENIED.name}: denied`);
  });

  it("does not count a permission defined outside the app's package as the app's own", async () => {
    const foreign = 'com.example.other.SEND';
    const parts = { uses: [...ALLOWED, foreign], defines: [foreign] };
    const result = await scan(withValues(apk({ manifest: manifest(parts) })));
    expect(result.code).toBe(1);
    expect(result.out).toContain(`  ${foreign}: not on the allowed list`);
  });
});

describe('package and targetSdk', () => {
  it("fails a package or a targetSdkVersion that is not app.json's", async () => {
    const parts = { pkg: 'com.example.other', sdk: [a('targetSdkVersion', TARGET_SDK - 1)] };
    const result = await scan(withValues(apk({ manifest: manifest(parts) })));
    expect(result.code).toBe(1);
    expect(lineOf(result.out, 'package')).toBe(
      `package: FAIL com.example.other, app.json: ${PACKAGE}`,
    );
    expect(lineOf(result.out, 'targetSdk')).toBe(
      `targetSdk: FAIL ${TARGET_SDK - 1}, app.json: ${TARGET_SDK}`,
    );
  });

  it('fails a manifest with no <uses-sdk> targetSdkVersion', async () => {
    const result = await scan(withValues(apk({ manifest: manifest({ sdk: null }) })));
    expect(lineOf(result.out, 'targetSdk')).toBe(
      'targetSdk: FAIL no <uses-sdk android:targetSdkVersion>',
    );
  });

  it('reads the same expectations the test does', () => {
    const expected = loadExpectations();
    expect(expected.package).toBe(PACKAGE);
    expect(expected.targetSdk).toBe(TARGET_SDK);
    expect([...expected.allowed.keys()]).toEqual(ALLOWED);
  });
});

describe('<application>', () => {
  it.each([
    [[a('allowBackup', false), a('debuggable', true)], 'android:debuggable true'],
    [
      [a('allowBackup', false), a('usesCleartextTraffic', true)],
      'android:usesCleartextTraffic true',
    ],
    [[a('label', 'x')], "android:allowBackup not set (Android's default: true)"],
    [[a('allowBackup', true)], 'android:allowBackup true'],
    [[a('allowBackup', 'true')], 'android:allowBackup true'],
    [
      [a('allowBackup', { ref: 0x7f050001 })],
      'android:allowBackup a resource reference (@0x7f050001): read it by hand',
    ],
    [
      [a('allowBackup', false), a('networkSecurityConfig', { ref: 0x7f110000 })],
      'android:networkSecurityConfig set: read the file it names by hand',
    ],
  ] as const)('fails %j: %s', async (app, expected) => {
    const result = await scan(withValues(apk({ manifest: manifest({ app }) })));
    expect(result.code).toBe(1);
    expect(lineOf(result.out, 'application')).toMatch(/^application: FAIL /);
    expect(lineOf(result.out, 'application')).toContain(expected);
  });

  it('passes debuggable and usesCleartextTraffic set to false', async () => {
    const app = [a('allowBackup', false), a('debuggable', false), a('usesCleartextTraffic', false)];
    const result = await scan(withValues(apk({ manifest: manifest({ app }) })));
    expect(result.code).toBe(0);
  });

  it('fails a manifest with no <application>', async () => {
    const result = await scan(withValues(apk({ manifest: manifest({ app: null }) })));
    expect(lineOf(result.out, 'application')).toBe('application: FAIL no <application> element');
  });
});

// ── 16 KB pages ────────────────────────────────────────────────────────────────────────────

describe('16 KB pages', () => {
  const arm = (data: Buffer, placement: Partial<ZipEntry> = { align: 16384 }) => [
    { name: 'lib/arm64-v8a/libapp.so', data, ...placement },
  ];

  it('fails a 64-bit library with a PT_LOAD aligned under 16384', async () => {
    const result = await scan(withValues(apk({ libs: arm(elf(64, [16384, 4096])) })));
    expect(result.code).toBe(1);
    expect(result.out).toContain(
      '  lib/arm64-v8a/libapp.so: a PT_LOAD p_align of 4096, under 16384',
    );
  });

  it('fails a stored 64-bit library at an offset that is not a multiple of 16384', async () => {
    const libs = arm(elf(64, [16384]), { align: 16384, shift: 8 });
    const offset = dataOffset(apkEntries({ libs }), 'lib/arm64-v8a/libapp.so');
    expect(offset % 16384).toBe(8);
    const result = await scan(withValues(apk({ libs })));
    expect(result.code).toBe(1);
    expect(result.out).toContain(
      `  lib/arm64-v8a/libapp.so: stored at file offset ${offset}, not a multiple of 16384`,
    );
  });

  it('passes a deflated 64-bit library at any offset (Android extracts it)', async () => {
    const result = await scan(
      withValues(apk({ libs: arm(elf(64, [16384]), { deflate: true, shift: 5 }) })),
    );
    expect(result.code).toBe(0);
    expect(lineOf(result.out, '16 KB pages')).toContain('0 stored (offsets checked), 1 compressed');
  });

  it('reports 32-bit libraries without failing them, and fails a build with no 64-bit one', async () => {
    const libs = [{ name: 'lib/armeabi-v7a/libapp.so', data: elf(32, [4096]) }];
    const result = await scan(withValues(apk({ libs })));
    expect(result.code).toBe(1);
    expect(lineOf(result.out, '16 KB pages')).toBe('16 KB pages: FAIL no 64-bit library to prove');
    expect(result.out).toContain('  32-bit, reported not required: 1 in armeabi-v7a');
  });

  it('fails a .so that is not an ELF file', async () => {
    const libs = [
      ...arm(elf(64, [16384])),
      { name: 'lib/x86_64/libbad.so', data: Buffer.from('MZ not elf') },
    ];
    const result = await scan(withValues(apk({ libs })));
    expect(result.code).toBe(1);
    expect(result.out).toContain('  lib/x86_64/libbad.so: not an ELF file');
  });

  it('reads PT_LOAD alignments from 32- and 64-bit headers and ignores other segments', () => {
    expect(elfInfo(elf(64, [65536, 16384]))).toEqual({ bits: 64, minAlign: 16384 });
    expect(elfInfo(elf(32, [4096]))).toEqual({ bits: 32, minAlign: 4096 });
    expect(elfInfo(elf(64, []))).toEqual({ error: 'no PT_LOAD segment' });
    const far = elf(64, [16384]);
    far.writeBigUInt64LE(BigInt(1 << 20), 0x20);
    expect(elfInfo(far)).toEqual({ error: 'program headers past its first 64 KiB' });
  });
});

// ── Secrets ────────────────────────────────────────────────────────────────────────────────

describe('secrets', () => {
  it.each([
    ['automatos', 'automatos key'],
    ['clerk', 'clerk key'],
    ['webhook', 'webhook key'],
    ['pem', 'a PEM private key'],
    ['serviceAccount', 'a service-account "private_key" field'],
    ['aws', 'an AWS key id (AKIA)'],
  ] as const)(
    'fails %s in a deflated classes.dex, naming the shape, never the value',
    async (kind, name) => {
      const value = FAKE[kind]();
      const extra = [
        {
          name: 'classes2.dex',
          data: Buffer.concat([DEX, Buffer.from(`\0${value}\0`)]),
          deflate: true,
        },
      ];
      const result = await scan(withValues(apk({ extra })));
      expect(result.code).toBe(1);
      expect(lineOf(result.out, 'secrets')).toBe('secrets: FAIL 1 finding(s); values not shown');
      expect(result.out).toContain(`  classes2.dex: looks like ${name}`);
      expect(`${result.out}\n${result.err}`).not.toContain(value);
    },
  );

  it('finds a key written as UTF-16 (resources.arsc)', async () => {
    const extra = [{ name: 'res/raw/keys.bin', data: Buffer.from(FAKE.clerk(), 'utf16le') }];
    const result = await scan(withValues(apk({ extra })));
    expect(result.out).toContain('  res/raw/keys.bin: looks like clerk key');
  });

  it('finds a key with a string length or another string right before it (DEX, Hermes)', () => {
    const key = `sk_live_${'A1b2'.repeat(12)}`;
    expect(String.fromCharCode(key.length)).toMatch(/[0-9A-Za-z]/);
    const dex = Buffer.concat([Buffer.from([0, key.length]), Buffer.from(key), Buffer.from([0])]);
    expect(findSecrets(dex)).toEqual(['clerk key']);
    expect(findSecrets(Buffer.from(`toString${key}`))).toEqual(['clerk key']);
    expect(findSecrets(Buffer.from(`ON${FAKE.aws()}Text`))).toEqual(['an AWS key id (AKIA)']);
  });

  // The first is a real bundle's: Clerk's own word, then whatever Hermes packed behind it.
  it.each(['V2mouseButtonotDoingDry streak', 'Utf8DecoderOverloadYieldragleaveCaselectTextInput'])(
    'takes no packed words for a key: the library’s bare sk_test_, then %s',
    (next) => {
      expect(findSecrets(Buffer.from(`Dry goodsk_test_${next}`))).toEqual([]);
      expect(findSecrets(Buffer.from(`sk_test_${next}${FAKE.clerk()}`))).toEqual(['clerk key']);
    },
  );

  it.each([false, true])(
    'finds a key cut by the 1 MiB window boundary (deflated: %s)',
    async (deflate) => {
      const value = FAKE.clerk();
      const start = CHUNK_BYTES - 9;
      const data = Buffer.concat([
        Buffer.alloc(start, 0x2e),
        Buffer.from(value),
        Buffer.alloc(4096, 0x2e),
      ]);
      const result = await scan(
        withValues(apk({ extra: [{ name: 'assets/big.bin', data, deflate }] })),
      );
      expect(result.out).toContain('  assets/big.bin: looks like clerk key');
    },
  );

  it('passes a bare prefix, a PEM header with no key under it and a publishable key', () => {
    const header = ['-----BEGIN', 'PRIVATE', 'KEY-----'].join(' ');
    const text = `sk_live_ ${header}\n----- ${PK} AKIA`;
    expect(findSecrets(Buffer.from(text))).toEqual([]);
  });
});

// ── An AAB ─────────────────────────────────────────────────────────────────────────────────

describe('scan-apk.mjs on an AAB', () => {
  it("passes a clean AAB read from aapt2's protobuf manifest; zip offsets are not judged", async () => {
    const result = await scan(withValues(aab()));
    expect(result.err).toBe('');
    expect(result.code).toBe(0);
    expect(lineOf(result.out, 'manifest')).toContain(
      "base/manifest/AndroidManifest.xml, aapt2's protobuf XML",
    );
    expect(lineOf(result.out, 'targetSdk')).toBe(`targetSdk: PASS ${TARGET_SDK}`);
    expect(lineOf(result.out, '16 KB pages')).toContain(
      '1 64-bit libraries (arm64-v8a), smallest p_align 16384; zip offsets not judged in an AAB',
    );
    expect(lineOf(result.out, 'build values')).toBe(
      'build values: PASS server URL present; publishable key present',
    );
  });

  it('fails the same problems in an AAB, attributes read by id when names are stripped', async () => {
    const parts = {
      uses: [...ALLOWED, DENIED.name],
      app: [a('allowBackup', true), a('debuggable', true)],
    };
    const libs = [{ name: 'base/lib/arm64-v8a/libapp.so', data: elf(64, [4096]) }];
    const result = await scan(
      withValues(aab({ manifest: manifest(parts), stripNames: true, libs })),
    );
    expect(result.code).toBe(1);
    expect(result.out).toContain(`  ${DENIED.name}: denied`);
    expect(lineOf(result.out, 'application')).toContain('android:debuggable true');
    expect(lineOf(result.out, 'application')).toContain('android:allowBackup true');
    expect(result.out).toContain('  base/lib/arm64-v8a/libapp.so: a PT_LOAD p_align of 4096');
  });

  it('parses the proto tree: names, depths, typed values; text nodes skipped', () => {
    const elements = parseProtoXml(protoManifest(manifest()));
    expect(elements[0]).toMatchObject({ name: 'manifest', depth: 0 });
    expect(elements.find((e) => e.name === 'activity')?.depth).toBe(2);
    const sdk = elements.find((e) => e.name === 'uses-sdk');
    expect(sdk?.attrs.find((x) => x.id === IDS.targetSdkVersion)?.value).toBe(TARGET_SDK);
    const app = elements.find((e) => e.name === 'application');
    expect(app?.attrs.find((x) => x.name === 'allowBackup')?.value).toBe(false);
    expect(app?.attrs.find((x) => x.name === 'label')?.value).toBe('@string/app_name');
  });
});

// ── When it cannot run ─────────────────────────────────────────────────────────────────────

describe('exit 2 when the scan cannot run', () => {
  const corrupt = (entries: ZipEntry[], patch: (bytes: Buffer) => void) => {
    const bytes = zip(entries);
    patch(bytes);
    return writeArchive(bytes);
  };
  const centralAt = (bytes: Buffer) => bytes.indexOf(Buffer.from([0x50, 0x4b, 0x01, 0x02]));

  it.each([
    [[], 'usage:'],
    [['a.apk', 'b.apk'], 'usage:'],
    [['x.apk', '--server-url'], 'usage:'],
    [['x.apk', '--server-url', 'http://plain.example.test'], 'must be an https address'],
    [['x.apk', '--publishable-key', 'pk_nope'], 'must be pk_'],
    [[path.join(os.tmpdir(), 'missing-scan-apk.apk')], 'does not exist'],
  ])('%j', async (args, message) => {
    const result = await scan(args);
    expect(result.code).toBe(2);
    expect(result.err).toContain(message);
  });

  it('refuses what its ZIP reader does not read', async () => {
    const entries = apkEntries();
    const cases: [string, string][] = [
      [writeArchive(Buffer.from('not a zip at all, just text')), 'not a ZIP file'],
      [writeArchive(zip(entries, 1)), 'an encrypted entry'],
      [corrupt(entries, (b) => b.writeUInt32LE(0xffffffff, b.length - 6)), 'zip64'],
      [corrupt(entries, (b) => b.writeUInt16LE(12, centralAt(b) + 10)), 'compression method 12'],
      [writeArchive(zip(entries).subarray(0, 4096)), 'not a ZIP file'],
      [writeArchive(zip([{ name: 'classes.dex', data: DEX }])), 'not an APK or an AAB'],
    ];
    for (const [file, message] of cases) {
      const result = await scan(withValues(file));
      expect(result.code, message).toBe(2);
      expect(result.err, message).toContain(message);
    }
  });

  it('refuses a manifest it cannot read and a deflated entry that does not inflate', async () => {
    const text = [{ name: 'AndroidManifest.xml', data: Buffer.from('<manifest/>') }];
    expect((await scan(withValues(writeArchive(zip(text))))).err).toContain(
      'not Android binary XML',
    );
    const entries = apkEntries();
    const broken = corrupt(entries, (b) => {
      const at = dataOffset(entries, 'classes.dex');
      b.fill(0xff, at, at + 8);
    });
    expect((await scan(withValues(broken))).code).toBe(2);
  });

  it('prints its usage for --help', async () => {
    const result = await scan(['--help']);
    expect(result.code).toBe(0);
    expect(result.out).toContain('usage: node scripts/release/scan-apk.mjs');
  });
});

// ── As a command ───────────────────────────────────────────────────────────────────────────

describe('scan-apk.mjs as a command', () => {
  it('exits 0, 1 and 2 from node', () => {
    const env = {
      ...process.env,
      EXPO_PUBLIC_SERVER_URL: '',
      EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY: '',
    };
    const command = (args: string[]) =>
      spawnSync(process.execPath, [SCRIPT, ...args], { encoding: 'utf8', env });
    const file = apk();
    expect(command(withValues(file)).status).toBe(0);
    const unchecked = command([file]);
    expect(unchecked.status).toBe(1);
    expect(unchecked.stderr).toContain('FAIL: 1 check(s) failed: build values.');
    expect(command([]).status).toBe(2);
  });

  it('lists entries from the central directory with their data offsets', () => {
    const entries = apkEntries();
    const listed = listEntries(writeArchive(zip(entries)));
    expect(listed.map((entry) => entry.name)).toEqual(entries.map((entry) => entry.name));
    const lib = listed.find((entry) => entry.name === 'lib/arm64-v8a/libapp.so');
    expect(lib?.dataOffset).toBe(dataOffset(entries, 'lib/arm64-v8a/libapp.so'));
    expect((lib?.dataOffset ?? 1) % 16384).toBe(0);
  });

  it('imports only Node built-ins and the key shapes; nothing that reaches the network', () => {
    const source = readFileSync(SCRIPT, 'utf8');
    const imports = [...source.matchAll(/from '([^']+)'/g)].map(([, name]) => name).sort();
    expect(imports).toEqual([
      './key-shapes.mjs',
      'node:buffer',
      'node:fs',
      'node:path',
      'node:process',
      'node:stream',
      'node:url',
      'node:zlib',
    ]);
    expect(source).not.toMatch(/\bfetch\(|node:(https?|net|tls|dgram|child_process)|spawn/);
  });
});
