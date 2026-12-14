// A push that arrives while the app is open (US-112's last box, US-116): about the group whose chat
// is on screen, it shows no banner and makes that chat read again at once; anything else (another
// group, the daily dry question, a push this app cannot read) shows as before and reads nothing.

import { describe, expect, it } from 'vitest';

import { chatOnScreen, isForChatOnScreen, pushArrived, showChat, showsBanner } from '../on-screen';

const PUSH = Object.freeze({ kind: 'message', groupId: 'g-1', id: 'i-1' });

describe('a push while the app is open', () => {
  it('is about the chat on screen only when its group is that chat’s', () => {
    expect(isForChatOnScreen(PUSH, 'g-1')).toBe(true);
    expect(isForChatOnScreen(PUSH, 'g-2')).toBe(false);
    expect(isForChatOnScreen(PUSH, null)).toBe(false);
    expect(isForChatOnScreen({}, 'g-1')).toBe(false);
    expect(isForChatOnScreen({ ...PUSH, kind: 'weight' }, 'g-1')).toBe(false);
  });

  it('shows no banner for the chat on screen, and one for anything else', () => {
    expect(showsBanner(PUSH, 'g-1')).toBe(false);
    expect(showsBanner(PUSH, null)).toBe(true);
    expect(showsBanner(PUSH, 'g-2')).toBe(true);
    // the daily dry question carries no data
    expect(showsBanner(undefined, 'g-1')).toBe(true);
  });

  it('makes the chat on screen read again at once when it is its group’s', () => {
    let reads = 0;
    const screen = { groupId: 'g-1', readNow: () => (reads += 1) };
    expect(pushArrived(PUSH, screen)).toBe(true);
    expect(pushArrived({ ...PUSH, groupId: 'g-2' }, screen)).toBe(false);
    expect(pushArrived(PUSH, null)).toBe(false);
    expect(reads).toBe(1);
  });

  it('knows the chat on screen until it goes, and an older chat leaving takes nothing away', () => {
    const first = { groupId: 'g-1', readNow: () => undefined };
    const second = { groupId: 'g-1', readNow: () => undefined };
    const hideFirst = showChat(first);
    expect(chatOnScreen()).toBe(first);
    const hideSecond = showChat(second);
    hideFirst();
    expect(chatOnScreen()).toBe(second);
    hideSecond();
    expect(chatOnScreen()).toBeNull();
  });
});
