// The wordings asked for at the first use: who is shown the lines, and which refusal asks for which.
// The sheet itself (MoreFirst.tsx) is read as source, as the other screens' wiring is: no renderer.

import { readFileSync } from 'node:fs';
import path from 'node:path';

import { describe, expect, it } from 'vitest';

import { fakeServer, refused } from '../../onboarding/__tests__/fake-server';
import { agree } from '../consent';
import { asksFirst, isRefusalFor, MORE_WORDING, SHARED_WORDING } from '../late-wordings';

const consent = (over: Record<string, unknown>) => ({
  agreed: true,
  version: '2027-05',
  current: '2027-03',
  photos: true,
  ...over,
});

async function refusalOf(code: string) {
  const server = fakeServer({ 'POST /v1/consent': refused(403, code) });
  return agree(server.client).then(
    () => null,
    (error: unknown) => error,
  );
}

describe('a wording asked for at the first use', () => {
  it('each names its own version', () => {
    expect(MORE_WORDING.version).toBe('2027-05');
    expect(SHARED_WORDING.version).toBe('2027-06');
  });

  it('having agreed to the week ahead is not having agreed to what people do together', () => {
    const agreedToMore = consent({ more: true, shared: false });
    expect(asksFirst(MORE_WORDING, agreedToMore)).toBe(false);
    expect(asksFirst(SHARED_WORDING, agreedToMore)).toBe(true);
    expect(asksFirst(SHARED_WORDING, consent({ more: true, shared: true }))).toBe(false);
  });

  it('asks while the phone has not read the person yet', () => {
    expect(asksFirst(MORE_WORDING, undefined)).toBe(true);
    expect(asksFirst(SHARED_WORDING, undefined)).toBe(true);
  });

  it('each refusal asks for its own wording, and nothing else does', async () => {
    const more = await refusalOf('more_consent_required');
    const shared = await refusalOf('shared_consent_required');
    expect(isRefusalFor(MORE_WORDING, more)).toBe(true);
    expect(isRefusalFor(SHARED_WORDING, more)).toBe(false);
    expect(isRefusalFor(SHARED_WORDING, shared)).toBe(true);
    expect(isRefusalFor(MORE_WORDING, shared)).toBe(false);
    expect(isRefusalFor(SHARED_WORDING, await refusalOf('consent_required'))).toBe(false);
    expect(isRefusalFor(SHARED_WORDING, new Error('shared_consent_required'))).toBe(false);
  });

  it('the sheet shows and records the wording it was opened for', () => {
    const source = readFileSync(path.join(__dirname, '..', 'MoreFirst.tsx'), 'utf8');
    expect(source).toContain('useMoreFirst(wording: LateWording = MORE_WORDING)');
    expect(source).toContain('version={more.wording.version}');
    expect(source).not.toContain('MORE_VERSION');
  });
});
