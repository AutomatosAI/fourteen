// A list beside what it opens, at each width the iPad standard checks: what is drawn, which pane
// shows while there is room for one, and how the opened item goes back.

import { describe, expect, it, vi } from 'vitest';

import { listDetail, paneHeader, type ListDetailInput } from '../list-detail';
import { widthClass } from '../width';

const at = (width: number, over: Partial<ListDetailInput<string>> = {}) =>
  listDetail<string>({
    size: widthClass(width),
    picked: null,
    initial: null,
    fallback: 'auto',
    focused: true,
    ...over,
  });

describe('the list’s own screen', () => {
  it('is the list alone below wide, with nothing opened behind it', () => {
    for (const width of [320, 375, 744, 834]) {
      const view = at(width);
      expect(view, String(width)).toMatchObject({ shown: null, narrow: 'first', marked: null });
    }
  });

  it('stands the first item beside the list when wide, its row marked', () => {
    for (const width of [1024, 1366]) {
      expect(at(width)).toMatchObject({ shown: 'auto', marked: 'auto', back: 'none' });
    }
  });

  it('opens nothing while another screen is on top', () => {
    expect(at(1024, { focused: false }).shown).toBeNull();
  });

  it('keeps what was picked on screen as the window narrows, with a way back to the list', () => {
    expect(at(1024, { picked: 'chef' }).shown).toBe('chef');
    expect(at(375, { picked: 'chef' })).toMatchObject({
      shown: 'chef',
      narrow: 'second',
      back: 'list',
    });
  });
});

describe('an item’s own screen', () => {
  it('is that item alone below wide, going back by the route', () => {
    expect(at(375, { initial: 'trainer' })).toMatchObject({
      shown: 'trainer',
      narrow: 'second',
      back: 'route',
      marked: null,
    });
  });

  it('stands beside the list when wide', () => {
    expect(at(1366, { initial: 'trainer' })).toMatchObject({ shown: 'trainer', back: 'none' });
    expect(at(1366, { initial: 'trainer', picked: 'chef' }).shown).toBe('chef');
  });
});

describe('the opened item’s header', () => {
  const toList = vi.fn();

  it('has no way back beside its list, one to the list, or the route’s own', () => {
    expect(paneHeader('none', '/coaches', toList)).toEqual({ root: true });
    expect(paneHeader('list', '/coaches', toList)).toEqual({ onBack: toList });
    expect(paneHeader('route', '/coaches', toList)).toEqual({ backFallback: '/coaches' });
  });
});
