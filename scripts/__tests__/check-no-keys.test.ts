// The key scan (scripts/check-no-keys.mjs): each shape is found in any case, a bare prefix or a
// name that ends in one is not, a finding never repeats the value, a file's bytes are read whatever
// their encoding (UTF-16 too), and the lines a branch adds are read with the commit and file they
// came from, a hunk's '+++' line included. Fake keys are built by joining their parts, so this
// file holds none.

import { describe as group, expect, it } from 'vitest';

import { describe, findAdded, findKeys, findKeysInBytes } from '../check-no-keys.mjs';

const BODY = 'A1b2C3d4E5f6G7h8J9k0';
const fake = (prefix: string): string => [prefix, BODY].join('_');

group('findKeys', () => {
  it.each([
    ['automatos', 'ak_srv'],
    ['automatos', 'ak_pub'],
    ['automatos', 'ak_prod'],
    ['clerk', 'sk_live'],
    ['clerk', 'sk_test'],
    ['webhook', 'whsec'],
  ])('finds %s key %s', (kind, prefix) => {
    expect(findKeys(`one\nconst key = '${fake(prefix)}';`)).toEqual([{ line: 2, kind, prefix }]);
  });

  it('passes a bare prefix, a short tail and a publishable key', () => {
    const text = ['ak_srv_', 'sk_live_short', fake('pk_live')].join('\n');
    expect(findKeys(text)).toEqual([]);
  });

  it('finds a prefix in any case', () => {
    expect(findKeys(fake('AK_SRV'))).toEqual([{ line: 1, kind: 'automatos', prefix: 'AK_SRV' }]);
    expect(findKeys(fake('Sk_Live'))).toEqual([{ line: 1, kind: 'clerk', prefix: 'Sk_Live' }]);
    expect(findKeys(fake('WHSEC'))).toEqual([{ line: 1, kind: 'webhook', prefix: 'WHSEC' }]);
  });

  it('passes a name that only ends in a prefix, and finds one after an underscore', () => {
    expect(findKeys(fake('TASK_TEST'))).toEqual([]);
    expect(findKeys(`X_${fake('sk_test')}`)).toEqual([
      { line: 1, kind: 'clerk', prefix: 'sk_test' },
    ]);
  });
});

group('findKeysInBytes', () => {
  it('reads a file with a NUL byte instead of skipping it', () => {
    const bytes = Buffer.concat([Buffer.from([0, 1, 2]), Buffer.from(`\n${fake('ak_pub')}`)]);
    expect(findKeysInBytes(bytes)).toEqual([{ line: 2, kind: 'automatos', prefix: 'ak_pub' }]);
  });

  it.each(['utf16le', 'utf16be'])('reads %s text', (encoding) => {
    const text = `first\nconst key = '${fake('sk_live')}';`;
    const le = Buffer.from(text, 'utf16le');
    const bytes = encoding === 'utf16le' ? le : Buffer.from(le).swap16();
    expect(findKeysInBytes(bytes)).toEqual([{ line: 2, kind: 'clerk', prefix: 'sk_live' }]);
  });

  it('reports a key once when both readings find it', () => {
    expect(findKeysInBytes(Buffer.from(fake('whsec')))).toHaveLength(1);
  });

  it('reads bytes that are not UTF-8', () => {
    const bytes = Buffer.concat([Buffer.from([0xff, 0xfe, 0x80]), Buffer.from(fake('ak_srv'))]);
    expect(findKeysInBytes(bytes)).toEqual([{ line: 1, kind: 'automatos', prefix: 'ak_srv' }]);
  });
});

group('findAdded', () => {
  it('names the commit and the file of each added line, and skips removed ones', () => {
    const log = [
      '@@commit:abc1234',
      'diff --git a/src/one.ts b/src/one.ts',
      '--- a/src/one.ts',
      '+++ b/src/one.ts',
      '@@ -1 +1 @@',
      `-${fake('sk_live')}`,
      `+${fake('ak_srv')}`,
      '@@commit:def5678',
      'diff --git a/two.md b/two.md',
      '--- /dev/null',
      '+++ b/two.md',
      '@@ -0,0 +1 @@',
      `+${fake('whsec')}`,
    ].join('\n');
    expect(findAdded(log)).toEqual([
      { commit: 'abc1234', file: 'src/one.ts', kind: 'automatos', prefix: 'ak_srv' },
      { commit: 'def5678', file: 'two.md', kind: 'webhook', prefix: 'whsec' },
    ]);
  });

  it("reads an added line that starts '++ ' as a line, not a file's header", () => {
    const log = [
      '@@commit:abc1234',
      'diff --git a/notes.md b/notes.md',
      'index 0000000..1111111 100644',
      '--- a/notes.md',
      '+++ b/notes.md',
      '@@ -1 +1,2 @@',
      ' kept',
      `+++ ${fake('sk_live')}`,
      '--- a removed line that starts with two dashes',
      `+++ ${fake('ak_prod')}`,
    ].join('\n');
    expect(findAdded(log)).toEqual([
      { commit: 'abc1234', file: 'notes.md', kind: 'clerk', prefix: 'sk_live' },
      { commit: 'abc1234', file: 'notes.md', kind: 'automatos', prefix: 'ak_prod' },
    ]);
  });

  it("takes the next file's name from its own header", () => {
    const log = [
      '@@commit:abc1234',
      'diff --git a/one.ts b/one.ts',
      '--- a/one.ts',
      '+++ b/one.ts',
      '@@ -0,0 +1 @@',
      '+fine',
      'diff --git a/two.ts b/two.ts',
      '--- /dev/null',
      '+++ b/two.ts',
      '@@ -0,0 +1 @@',
      `+${fake('whsec')}`,
    ].join('\n');
    expect(findAdded(log)).toEqual([
      { commit: 'abc1234', file: 'two.ts', kind: 'webhook', prefix: 'whsec' },
    ]);
  });
});

group('describe', () => {
  it('says where and what, never the value', () => {
    const line = describe({ file: 'a.ts', line: 3, kind: 'clerk', prefix: 'sk_live' });
    expect(line).toContain('a.ts:3:');
    expect(line).toContain('a Clerk secret key (sk_live_...)');
    expect(line).not.toContain(BODY);
  });

  it('names the commit for an added line', () => {
    const line = describe({ commit: 'abc1234', file: 'a.ts', kind: 'automatos', prefix: 'ak_pub' });
    expect(line.startsWith('abc1234 a.ts: adds a line that looks like an Automatos key')).toBe(
      true,
    );
  });
});
