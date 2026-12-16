// A push about one of several groups (PRD-003 US-301): a tap opens the group it is about (put on
// screen first, then the chat at its item), a push for a group the person is no longer in opens
// nothing, and whether a push shows while a chat is open goes by that chat's group.

import { readFileSync } from 'node:fs';
import path from 'node:path';

import { describe, expect, it } from 'vitest';

import { isForChatOnScreen, showsBanner } from '../on-screen';
import { tapGroup, tapTarget } from '../tap';

const GROUPS = ['g-1', 'g-2'];
const source = (file: string) => readFileSync(path.resolve(__dirname, '..', file), 'utf8');

describe('a tap on a push about one of several groups', () => {
  it('is about the group the push names, when the person is in it', () => {
    expect(tapGroup({ kind: 'mention', groupId: 'g-2', id: 'i-1' }, GROUPS)).toBe('g-2');
    expect(tapGroup({ kind: 'mention', groupId: 'g-old', id: 'i-1' }, GROUPS)).toBeNull();
    expect(tapGroup({ kind: 'mention', groupId: 'g-2' }, [])).toBeNull();
    expect(tapGroup({}, GROUPS)).toBeNull();
  });

  it('opens the chat of that group at its item, whichever group was on screen', () => {
    const data = { kind: 'message', groupId: 'g-2', id: 'i-9' };
    expect(tapTarget(data, tapGroup(data, GROUPS))).toEqual({ kind: 'chat_item', itemId: 'i-9' });
  });

  it('puts the group on screen before it navigates', () => {
    const taps = source('PushTaps.tsx');
    const picked = taps.indexOf('pick(groupId);');
    expect(picked).toBeGreaterThan(0);
    expect(taps.indexOf('router.navigate', picked)).toBeGreaterThan(picked);
    expect(source('use-push.ts')).toMatch(/tapGroup\(tap\.data, latest\.current\.groupIds/);
  });
});

describe('a push while a chat is open', () => {
  it('goes by the open chat’s group: no banner for its own, a banner for another', () => {
    const push = { kind: 'message', groupId: 'g-2', id: 'i-1' };
    expect(isForChatOnScreen(push, 'g-2')).toBe(true);
    expect(showsBanner(push, 'g-2')).toBe(false);
    expect(showsBanner(push, 'g-1')).toBe(true);
    expect(showsBanner(push, null)).toBe(true);
  });
});
