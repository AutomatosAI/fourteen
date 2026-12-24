// The consent wording as an iPad shows it (PRD-009 US-906, iPad standard T8): what stays on the
// device says "this iPad", and the notification address is the iPad's. Held as Android's is
// (wording.test.ts): each version by its own SHA-256, append only. Recorded before any iPad
// release, so nobody has agreed to another wording on an iPad.

import { createHash } from 'node:crypto';

import { describe, expect, it, vi } from 'vitest';

vi.mock('../../layout/device', () => ({ deviceWord: () => 'iPad' }));

const { AI_COMPANIES, CONSENT_VERSION } = await import('../strings');
const { KNOWN_VERSIONS, addedFor, wordingText } = await import('../wording');

const IPAD_DIGESTS: Readonly<Record<string, string>> = Object.freeze({
  '2027-01': 'a5a4cdddbdbf6e90723df7bf719edb5a86dbfc7598a76807e5852ba5e0aa7ba4',
  '2027-02': 'e333cab40562aa429d95b5019ee26d73bcec64bf2b7509e63b3be537efa5aa2b',
  '2027-03': '265af2d3ebb66cb95b29adbebb7ca782f7d2815e43cf2899953ce07c742e185e',
  '2027-04': '8146413c64414678cdcf5d6ed86cd38986edbfe341586da1ddb7362b08c4b053',
  '2027-05': 'a9c7ec30d82fb114268944608a3351855819b35f42645619b56e37d469039142',
  '2027-06': '5e0373053ba33e976f0e3d7ccd8a1ab091c4e0e9bbc03e3c00256b69e4361e41',
});

const digest = (text: string) => createHash('sha256').update(text).digest('hex');
const textOf = (version: string) => {
  const added = addedFor(version);
  if (added === null) throw new Error(`no lines for ${version}`);
  return wordingText(AI_COMPANIES, added);
};

describe('the wording on an iPad', () => {
  it('says the iPad, never a phone of the person’s own', () => {
    const text = textOf('2027-06');
    expect(text).toContain('Stays on this iPad');
    expect(text).toContain('Your iPad’s notification address');
    expect(text).toContain('on a list you keep to yourself stay on this iPad');
    expect(text).not.toMatch(/\b(?:this|your) phone\b/i);
  });

  it('is recorded for every version, by its own digest', () => {
    expect(Object.keys(IPAD_DIGESTS)).toEqual([...KNOWN_VERSIONS]);
    for (const [version, recorded] of Object.entries(IPAD_DIGESTS)) {
      expect(digest(textOf(version)), version).toBe(recorded);
    }
    expect(IPAD_DIGESTS[CONSENT_VERSION]).toBeDefined();
  });
});
