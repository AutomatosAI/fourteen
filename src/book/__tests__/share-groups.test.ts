// Sharing one of the person's own workouts or recipes into one of several groups (share-groups.ts,
// ShareSheet.tsx; PRD-003 US-301): `sharedIn` read tolerantly, the groups it is in and those it can
// still go to, the names for the line under it, and a server before several groups (no `sharedIn`)
// keeping the one Share it always had.

import { describe, expect, it } from 'vitest';

import type { MyGroup } from '../../group/on-screen';
import { bookItemOf, type BookItem } from '../schemas';
import { namesOf, sharedGroups, shareTargets } from '../share-groups';
import { bookItem } from './fixtures';

const group = (id: string, name: string): MyGroup => ({ id, name, role: 'member', mark: null });
const GROUPS = [group('g-1', 'January, lads'), group('g-2', 'The family'), group('g-3', 'Work')];

const item = (fields: Record<string, unknown> = {}): BookItem => {
  const read = bookItemOf(bookItem('w-1', fields));
  if (read === null) throw new Error('the fixture did not read');
  return read;
};

describe('where one of the person’s items is shared', () => {
  it('reads `sharedIn`, and an item with none or a broken one as unknown', () => {
    expect(item({ sharedIn: ['g-1'] }).sharedIn).toEqual(['g-1']);
    expect(item().sharedIn).toBeUndefined();
    expect(item({ sharedIn: 'g-1' }).sharedIn).toBeUndefined();
  });

  it('lists the groups it is in, in the person’s order, and those it can still go to', () => {
    const shared = item({ sharedIn: ['g-3', 'g-1', 'gone'] });
    expect(sharedGroups(shared, GROUPS).map((one) => one.id)).toEqual(['g-1', 'g-3']);
    expect(shareTargets(shared, GROUPS).map((one) => one.id)).toEqual(['g-2']);
  });

  it('offers no group to pick when the server does not say where it is', () => {
    expect(shareTargets(item(), GROUPS)).toEqual([]);
    expect(sharedGroups(item(), GROUPS)).toEqual([]);
  });

  it('names the groups for the line under it', () => {
    expect(namesOf([])).toBe('');
    expect(namesOf(GROUPS.slice(0, 1))).toBe('January, lads');
    expect(namesOf(GROUPS)).toBe('January, lads, The family and Work');
  });
});
