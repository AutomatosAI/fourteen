// One run at a time (one-at-a-time.ts): a second press while the first runs does nothing.

import { readFileSync } from 'node:fs';
import path from 'node:path';

import { describe, expect, it, vi } from 'vitest';

import { createOneAtATime } from '../one-at-a-time';

describe('one run at a time', () => {
  it('drops a second run while the first has not settled, then takes the next', () => {
    const once = createOneAtATime();
    const settles: (() => void)[] = [];
    const run = vi.fn((done: () => void) => {
      settles.push(done);
    });
    once(run);
    once(run);
    expect(run).toHaveBeenCalledTimes(1);
    settles[0]?.();
    once(run);
    expect(run).toHaveBeenCalledTimes(2);
  });

  it('a run that settles twice frees the guard once, never for a run still going', () => {
    const once = createOneAtATime();
    let first: () => void = () => undefined;
    once((done) => {
      first = done;
    });
    first();
    const second = vi.fn();
    once(second);
    first();
    once(second);
    expect(second).toHaveBeenCalledTimes(1);
  });
});

// No renderer here, so the screens are read: each call a double press could send twice goes
// through the guard, and is freed when it settles.
describe('the screens that send once', () => {
  it.each([
    ['src/group/start/StartGroupScreen.tsx', 'start.mutate(group, { onSettled: done })'],
    ['src/group/JoinScreen.tsx', 'onSettled: done'],
    ['src/consent/ConsentScreen.tsx', 'mutation.mutate(undefined, { onSettled: done })'],
    ['src/onboarding/NameScreen.tsx', 'save.mutate(name, { onSettled: done })'],
  ])('%s sends through the guard', (file, call) => {
    const source = readFileSync(path.resolve(__dirname, '../../..', file), 'utf8');
    expect(source).toContain('useOneAtATime()');
    expect(source).toContain(`once((done) =>`);
    expect(source).toContain(call);
  });
});
