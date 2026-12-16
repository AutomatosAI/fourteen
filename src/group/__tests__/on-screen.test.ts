// The group on screen (on-screen.ts; PRD-003 US-301): the person's groups from GET /v1/me, from
// `group` alone on a server before several groups (and then no call names a group), the one picked
// last while the person is still in it, else the first; the five-group cap; the group shown after
// leaving one; the pick and the marks kept per person; and the dot.

import { describe, expect, it } from 'vitest';

import { MeSchema } from '../../onboarding/me';
import { ME_READY } from '../../onboarding/__tests__/fake-server';
import { PHONE_CHOICES } from '../../session/leave';
import {
  GROUPS_MOST,
  MARKS_STORAGE_KEY,
  MarksSchema,
  ON_SCREEN_STORAGE_KEY,
  PickedSchema,
  canAddGroup,
  groupsOf,
  hasNews,
  marksFor,
  marksListed,
  marksRead,
  marksWithout,
  nextAfterLeaving,
  onScreenOf,
  pickedFor,
  scopeOf,
  takesGroup,
  withNewGroup,
  type MyGroup,
} from '../on-screen';

const LADS = { id: 'g-1', name: 'January, lads', role: 'owner', mark: 'm1' } as const;
const FAMILY = { id: 'g-2', name: 'The family', role: 'member', mark: 'm7' } as const;
const WORK = { id: 'g-3', name: 'Work', role: 'member', mark: null } as const;

const me = (fields: Record<string, unknown>) => MeSchema.parse({ ...ME_READY, ...fields });
const several = me({
  group: { id: LADS.id, name: LADS.name, role: LADS.role },
  groups: [LADS, FAMILY, WORK],
});

describe('the person’s groups', () => {
  it('reads `groups`, the one joined first first', () => {
    expect(groupsOf(several).map((group) => group.id)).toEqual(['g-1', 'g-2', 'g-3']);
    expect(takesGroup(several)).toBe(true);
  });

  it('reads an older server’s `group` as the list of one, naming no group on a call', () => {
    const older = me({ group: { id: 'g-1', name: 'January, lads', role: 'owner' } });
    expect(older.groups).toBeUndefined();
    expect(groupsOf(older)).toEqual([{ ...LADS, mark: null }]);
    expect(takesGroup(older)).toBe(false);
    expect(scopeOf(older, null)).toEqual({ id: 'g-1', send: false });
  });

  it('never reads a broken `groups` as being in fewer: the read fails, and an unknown role is a member', () => {
    const group = { id: 'g-1', name: 'x', role: 'owner' };
    expect(() => me({ group, groups: 'yes' })).toThrow();
    expect(() => me({ group, groups: [group, { id: 'g-2' }] })).toThrow();
    const newer = me({ group, groups: [group, { id: 'g-2', name: 'y', role: 'captain' }] });
    expect(groupsOf(newer).map(({ id, role }) => [id, role])).toEqual([
      ['g-1', 'owner'],
      ['g-2', 'member'],
    ]);
  });

  it('reads a missing mark as none', () => {
    const noMark = me({ groups: [{ id: 'g-1', name: 'x', role: 'owner' }] });
    expect(groupsOf(noMark)[0]?.mark).toBeNull();
  });

  it('is in none: no group on screen, no scope', () => {
    const none = me({ group: null, groups: [] });
    expect(groupsOf(none)).toEqual([]);
    expect(scopeOf(none, 'g-1')).toBeNull();
  });
});

describe('the group on screen', () => {
  const groups = groupsOf(several);

  it('is the one picked while the person is in it, else the first', () => {
    expect(onScreenOf(groups, 'g-2')?.id).toBe('g-2');
    expect(onScreenOf(groups, 'gone')?.id).toBe('g-1');
    expect(onScreenOf(groups, null)?.id).toBe('g-1');
    expect(onScreenOf([], 'g-2')).toBeNull();
    expect(scopeOf(several, 'g-3')).toEqual({ id: 'g-3', send: true });
  });

  it('after leaving one: the next in the list, else the one before, else none', () => {
    expect(nextAfterLeaving(groups, 'g-1')?.id).toBe('g-2');
    expect(nextAfterLeaving(groups, 'g-3')?.id).toBe('g-2');
    expect(nextAfterLeaving([groups[0] as MyGroup], 'g-1')).toBeNull();
  });

  it('lets a person start or join another until they are in five', () => {
    const five = Array.from({ length: GROUPS_MOST }, (_, at) => ({ ...WORK, id: `g-${at}` }));
    expect(GROUPS_MOST).toBe(5);
    expect(canAddGroup(five.slice(0, 4))).toBe(true);
    expect(canAddGroup(five)).toBe(false);
  });

  it('keeps the pick for the person signed in: another person’s reads as none', () => {
    const kept = PickedSchema.parse({ owner: 'user_1', groupId: 'g-2' });
    expect(pickedFor(kept, 'user_1')).toBe('g-2');
    expect(pickedFor(kept, 'user_2')).toBeNull();
    expect(pickedFor(null, 'user_1')).toBeNull();
    expect(PickedSchema.safeParse({ owner: '', groupId: 'g' }).success).toBe(false);
  });
});

describe('the dot', () => {
  const groups = groupsOf(several);

  it('is drawn where the mark differs from the last one this phone saw', () => {
    expect(hasNews(LADS, { 'g-1': 'm0' })).toBe(true);
    expect(hasNews(LADS, { 'g-1': 'm1' })).toBe(false);
  });

  it('is not drawn for a group never seen, or with no mark', () => {
    expect(hasNews(LADS, {})).toBe(false);
    expect(hasNews(WORK, { 'g-3': 'x' })).toBe(false);
  });

  it('starts each group listed from its mark, and forgets a group the person left', () => {
    const listed = marksListed({ 'g-1': 'm0', gone: 'z' }, groups);
    expect(listed).toEqual({ 'g-1': 'm0', 'g-2': 'm7' });
    expect(marksListed(listed, groups)).toBe(listed);
  });

  it('a chat read takes the mark now; leaving a group drops its mark', () => {
    const read = marksRead({ 'g-1': 'm0' }, LADS);
    expect(read).toEqual({ 'g-1': 'm1' });
    expect(marksRead(read, LADS)).toBe(read);
    expect(marksWithout(read, 'g-1')).toEqual({});
    expect(marksWithout(read, 'g-2')).toBe(read);
  });

  it('keeps the marks for the person signed in, and no more than ten groups', () => {
    const kept = MarksSchema.parse({ owner: 'user_1', marks: { 'g-1': 'm1' } });
    expect(marksFor(kept, 'user_1')).toEqual({ 'g-1': 'm1' });
    expect(marksFor(kept, 'user_2')).toEqual({});
    const many = Object.fromEntries(Array.from({ length: 11 }, (_, at) => [`g-${at}`, 'm']));
    expect(MarksSchema.safeParse({ owner: 'user_1', marks: many }).success).toBe(false);
  });
});

describe('a group just started or joined', () => {
  const NEW = { id: 'g-9', name: 'Saturday swim', role: 'member', mark: null } as const;

  it('is listed at the end at once, for a person already in a group', () => {
    const next = withNewGroup(several, NEW);
    expect(groupsOf(next).map((group) => group.id)).toEqual(['g-1', 'g-2', 'g-3', 'g-9']);
    expect(onScreenOf(groupsOf(next), 'g-9')?.id).toBe('g-9');
    expect(several.groups).toHaveLength(3);
  });

  it('is not listed twice', () => {
    expect(withNewGroup(several, { ...FAMILY })).toBe(several);
  });

  it('waits for the read for a first group, and on an older server', () => {
    const none = me({ group: null, groups: [] });
    expect(withNewGroup(none, NEW)).toBe(none);
    const older = me({ group: { id: 'g-1', name: 'January, lads', role: 'owner' } });
    expect(withNewGroup(older, NEW)).toBe(older);
  });
});

describe('what the phone keeps about the groups', () => {
  it('goes with the person: neither entry is a phone choice the one clearing keeps', () => {
    expect(PHONE_CHOICES).not.toContain(ON_SCREEN_STORAGE_KEY);
    expect(PHONE_CHOICES).not.toContain(MARKS_STORAGE_KEY);
  });
});
