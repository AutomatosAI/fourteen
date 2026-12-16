// The group chat's unsent words belong to that group: no longer being in it (leaving, being
// removed, the group changing) forgets them, and a box that stays mounted while the group changes
// shows and keeps the new group's words, never the old group's.

import { readFileSync } from 'node:fs';
import path from 'node:path';

import { afterEach, describe, expect, it } from 'vitest';

import { createQueryClient } from '../../api/query-client';
import { clearGroupFromPhone } from '../../leaving/on-phone';
import { ALWAYS_LIVE, advanceGeneration, liveNow } from '../../session/generation';
import { memoryStorage } from '../../storage/encrypted-storage';
import {
  draftKey,
  draftOf,
  followKey,
  forgetDrafts,
  forgetGroupDrafts,
  keepDraft,
  typed,
  type DraftState,
} from '../drafts';
import { chatClearSteps } from '../on-phone';

const G1 = draftKey({ kind: 'group', groupId: 'g1' });
const G2 = draftKey({ kind: 'group', groupId: 'g2' });
const COACH = draftKey({ kind: 'coach', coach: 'trainer' });

afterEach(() => forgetDrafts());

describe('no longer in the group: its chat draft goes', () => {
  it('forgetGroupDrafts forgets every group box and keeps the coach threads', () => {
    keepDraft(G1, 'see you at six');
    keepDraft(COACH, 'legs or arms?');
    forgetGroupDrafts();
    expect(draftOf(G1)).toBe('');
    expect(draftOf(COACH)).toBe('legs or arms?');
  });

  it('forgetGroupDrafts with a group forgets only that group’s box (PRD-003 US-301)', () => {
    keepDraft(G1, 'see you at six');
    keepDraft(G2, 'five-a-side at eight');
    forgetGroupDrafts('g1');
    expect(draftOf(G1)).toBe('');
    expect(draftOf(G2)).toBe('five-a-side at eight');
  });

  // The same steps leaving, removal and a changed group run (src/leaving/on-phone.ts with
  // useChatClearing's steps), so the words never come back on rejoining.
  it('the chat’s clearing steps, run by the group clearing, forget it', async () => {
    keepDraft(G1, 'see you at six');
    const queryClient = createQueryClient();
    const failures = await clearGroupFromPhone({
      queryClient,
      storage: () => memoryStorage(),
      cancelReminder: async () => {},
      alsoClear: chatClearSteps(queryClient, 'g1', () => {}, forgetGroupDrafts),
    });
    expect(failures).toBe(0);
    expect(draftOf(G1)).toBe('');
  });

  it('useChatClearing hands the chat’s steps forgetGroupDrafts', () => {
    const source = readFileSync(path.resolve(__dirname, '../use-chat.ts'), 'utf8');
    expect(source).toMatch(
      /chatClearSteps\(queryClient, groupId, forgetSessionPosts, forgetGroupDrafts\)/,
    );
  });
});

describe('the box follows its key (use-draft.ts)', () => {
  it('keeps its state while the key holds', () => {
    const state: DraftState = { key: G1, text: 'half a' };
    expect(followKey(state, G1)).toBe(state);
  });

  it('shows the new group’s own draft at once when the group changes', () => {
    keepDraft(G2, 'second group words');
    expect(followKey({ key: G1, text: 'first group words' }, G2)).toEqual({
      key: G2,
      text: 'second group words',
    });
    expect(followKey({ key: G1, text: 'first group words' }, 'group:g3')).toEqual({
      key: 'group:g3',
      text: '',
    });
  });

  it('typing after the change keeps the words under the new key, never the old', () => {
    keepDraft(G1, 'first group words');
    const after = typed(
      { key: G1, text: 'first group words' },
      { key: G2, live: ALWAYS_LIVE },
      (current) => `${current}hi`,
    );
    expect(after).toEqual({ key: G2, text: 'hi' });
    expect(draftOf(G2)).toBe('hi');
    expect(draftOf(G1)).toBe('first group words');
  });

  it('typing under the same key keeps the draft', () => {
    expect(
      typed(
        { key: G1, text: 'see' },
        { key: G1, live: ALWAYS_LIVE },
        (current) => `${current} you`,
      ),
    ).toEqual({
      key: G1,
      text: 'see you',
    });
    expect(draftOf(G1)).toBe('see you');
  });

  it('the hook renders the followed state and saves through typed', () => {
    const source = readFileSync(path.resolve(__dirname, '../use-draft.ts'), 'utf8');
    expect(source).toContain('const current = followKey(state, key);');
    expect(source).toContain('return [current.text, set] as const;');
    expect(source).toContain('const [live] = useState(liveNow);');
    expect(source).toContain('typed(previous, { key, live }, next)');
  });
});

describe('a change after the person left the phone', () => {
  // ThreadScreen's settle: the coach's reply ends after sign-out, and the box, which holds a second
  // message typed while it streamed, is set again.
  it('is never kept, so the next person does not read it', () => {
    const live = liveNow();
    const state = typed({ key: COACH, text: '' }, { key: COACH, live }, 'my second message');
    expect(draftOf(COACH)).toBe('my second message');
    advanceGeneration();
    forgetDrafts();
    typed(state, { key: COACH, live }, (current) => (current === 'the first' ? '' : current));
    expect(draftOf(COACH)).toBe('');
  });
});
