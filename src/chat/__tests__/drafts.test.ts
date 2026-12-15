// A half-typed message survives leaving its screen (Android's system back, iOS's swipe back, the
// header's Back) and comes back when the screen does; it lives in memory only.

import { readFileSync } from 'node:fs';
import path from 'node:path';

import { afterEach, describe, expect, it } from 'vitest';

import { draftKey, draftOf, forgetDrafts, keepDraft } from '../drafts';

afterEach(() => forgetDrafts());

describe('drafts', () => {
  it('each box keeps its own words', () => {
    const coach = draftKey({ kind: 'coach', coach: 'trainer' });
    const group = draftKey({ kind: 'group', groupId: 'g1' });
    keepDraft(coach, 'legs or arms?');
    keepDraft(group, 'who is in tonight');
    expect(draftOf(coach)).toBe('legs or arms?');
    expect(draftOf(group)).toBe('who is in tonight');
    expect(draftOf(draftKey({ kind: 'coach', coach: 'chef' }))).toBe('');
  });

  it('an emptied box, or one of spaces only, keeps nothing', () => {
    keepDraft('coach:auto', 'hi');
    keepDraft('coach:auto', '   ');
    expect(draftOf('coach:auto')).toBe('');
  });

  it('forgetting clears every box', () => {
    keepDraft('coach:auto', 'hi');
    forgetDrafts();
    expect(draftOf('coach:auto')).toBe('');
  });

  it('is never written to the phone’s storage', () => {
    const source = readFileSync(path.resolve(__dirname, '../drafts.ts'), 'utf8');
    expect(source).not.toMatch(/^import /m);
  });

  it('both message boxes read and keep their text through it', () => {
    ['../ChatScreen.tsx', '../../coaches/ThreadScreen.tsx'].forEach((file) => {
      const source = readFileSync(path.resolve(__dirname, file), 'utf8');
      expect(source, file).toContain('useDraft(draftKey(');
    });
  });
});
