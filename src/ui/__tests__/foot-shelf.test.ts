// The one bar at the foot (PRD-008): who holds the shelf above the tabs, place by place.

import { describe, expect, it, vi } from 'vitest';

import { hasShelf, holdShelf, watchShelves } from '../foot-shelf';

describe('the shelf above the tabs', () => {
  it('is held for its own place alone, and let go', () => {
    const letGo = holdShelf('today');
    expect(hasShelf('today')).toBe(true);
    expect(hasShelf('group')).toBe(false);
    letGo();
    expect(hasShelf('today')).toBe(false);
  });

  it('stays while the screen that came in its place holds it', () => {
    const first = holdShelf('group');
    const second = holdShelf('group');
    first();
    first();
    expect(hasShelf('group')).toBe(true);
    second();
    expect(hasShelf('group')).toBe(false);
  });

  it('tells the bar of each change until it stops watching', () => {
    const tell = vi.fn();
    const stop = watchShelves(tell);
    const letGo = holdShelf('today');
    expect(tell).toHaveBeenCalledTimes(1);
    stop();
    letGo();
    expect(tell).toHaveBeenCalledTimes(1);
  });
});
