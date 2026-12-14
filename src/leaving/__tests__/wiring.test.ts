// Leaving, wired (US-119, US-120): the gate's watch on the person's group (no-longer-in.ts: a group
// the phone saw that the server no longer answers is cleared, and "You're no longer in {group}."
// is said unless the person left it themselves here), the client watched for 404 no_group, and
// what Group settings reads from the group (for-you.ts: the leave words' asker with `nextOwner`,
// and whom the owner may remove).

import { describe, expect, it } from 'vitest';

import { groupBody } from '../../group/__tests__/fixtures';
import { GroupSchema } from '../../group/schemas';
import { leaveAskerOf, memberNamed, removableOf } from '../../group/settings/for-you';
import { fakeServer, refused } from '../../onboarding/__tests__/fake-server';
import { LastGroupSchema, noticeAfter, watchGroup, type GroupNotice } from '../no-longer-in';
import { LEAVING_COPY } from '../strings';
import { isNoGroup, watchNoGroup } from '../watch-no-group';
import { leaveWords } from '../words';

const LADS = Object.freeze({ id: 'g-1', name: 'January, lads' });
const OTHER = Object.freeze({ id: 'g-2', name: 'Sunday League' });

describe('the gate’s watch on the group', () => {
  it('changes nothing while the group is the one the phone saw, or there is none either way', () => {
    expect(watchGroup(LADS, LADS, null)).toEqual({ kind: 'same' });
    expect(watchGroup(null, null, null)).toEqual({ kind: 'same' });
  });

  it('keeps a group it had not seen: a first read, a new group, a new name', () => {
    expect(watchGroup(null, LADS, null)).toEqual({ kind: 'seen', group: LADS });
    expect(watchGroup(LADS, OTHER, null)).toEqual({ kind: 'seen', group: OTHER });
    const renamed = { ...LADS, name: 'February, lads' };
    expect(watchGroup(LADS, renamed, null)).toEqual({ kind: 'seen', group: renamed });
  });

  it('a removal: clears the group and says "You’re no longer in {group}."', () => {
    expect(watchGroup(LADS, null, null)).toEqual({
      kind: 'lost',
      name: 'January, lads',
      tell: true,
      clear: true,
    });
    expect(LEAVING_COPY.noLongerIn('January, lads')).toBe('You’re no longer in January, lads.');
  });

  it('the person’s own leaving here: nothing said, nothing more to clear', () => {
    expect(watchGroup(LADS, null, 'g-1')).toEqual({
      kind: 'lost',
      name: 'January, lads',
      tell: false,
      clear: false,
    });
    // a mark for another group does not hide this one
    expect(watchGroup(LADS, null, 'g-2')).toMatchObject({ tell: true, clear: true });
  });

  it('a group left here, joined again and then lost to a removal is told and cleared', () => {
    const NONE: GroupNotice = { line: null, leftHere: null };
    // the person leaves on this phone: the mark, then the read with no group
    const marked: GroupNotice = { ...NONE, leftHere: LADS.id };
    const left = watchGroup(LADS, null, marked.leftHere);
    expect(left).toMatchObject({ tell: false, clear: false });
    const afterLeaving = noticeAfter(marked, left);
    expect(afterLeaving).toEqual(marked);
    // they join the same group again: the mark ends with the line
    const joined = watchGroup(null, LADS, afterLeaving.leftHere);
    const afterJoining = noticeAfter(afterLeaving, joined);
    expect(afterJoining).toEqual(NONE);
    // the owner removes them: said, and the phone cleared
    const removed = watchGroup(LADS, null, afterJoining.leftHere);
    expect(removed).toMatchObject({ kind: 'lost', tell: true, clear: true });
    expect(noticeAfter(afterJoining, removed)).toEqual({ line: 'January, lads', leftHere: null });
  });

  it('the notice: a group seen ends the line, a step that changes nothing keeps it', () => {
    const told: GroupNotice = { line: 'January, lads', leftHere: null };
    expect(noticeAfter(told, { kind: 'same' })).toEqual(told);
    expect(noticeAfter(told, { kind: 'seen', group: OTHER })).toEqual({
      line: null,
      leftHere: null,
    });
    // their own leaving of another group says nothing and leaves an earlier line standing
    const own = { kind: 'lost', name: 'Sunday League', tell: false, clear: false } as const;
    expect(noticeAfter({ line: 'January, lads', leftHere: 'g-2' }, own)).toEqual({
      line: 'January, lads',
      leftHere: 'g-2',
    });
  });

  it('reads the phone’s entry with zod: anything else is none', () => {
    expect(LastGroupSchema.safeParse(LADS).success).toBe(true);
    expect(LastGroupSchema.safeParse(null).success).toBe(true);
    expect(LastGroupSchema.safeParse({ id: '' }).success).toBe(false);
  });
});

describe('the client, watched for 404 no_group', () => {
  it('tells the watcher on a no_group from any route, and passes the error on', async () => {
    const server = fakeServer({ 'GET /v1/today': refused(404, 'no_group') });
    let seen = 0;
    const client = watchNoGroup(server.client, () => {
      seen += 1;
    });
    await expect(client.request({ method: 'GET', path: '/v1/today' })).rejects.toMatchObject({
      code: 'no_group',
    });
    await expect(client.stream({ method: 'GET', path: '/v1/today' })).rejects.toBeDefined();
    await expect(client.binary({ method: 'GET', path: '/v1/today' })).rejects.toBeDefined();
    expect(seen).toBe(3);
  });

  it('says nothing of any other refusal, and passes answers through', async () => {
    const server = fakeServer({
      'GET /v1/invites/X': refused(404, 'invite_not_found'),
      'POST /v1/groups/current/leave': { status: 204 },
    });
    let seen = 0;
    const client = watchNoGroup(server.client, () => {
      seen += 1;
    });
    await expect(client.request({ method: 'GET', path: '/v1/invites/X' })).rejects.toBeDefined();
    await expect(
      client.request({ method: 'POST', path: '/v1/groups/current/leave' }),
    ).resolves.toBeUndefined();
    expect(seen).toBe(0);
    expect(client.server).toBe(server.client.server);
    expect(isNoGroup(new Error('no_group'))).toBe(false);
  });
});

describe('Group settings’ “For you”', () => {
  const group = (overrides: Record<string, unknown> = {}) =>
    GroupSchema.parse(groupBody(overrides));

  it('reads `nextOwner` from the group, and its words name who takes over', () => {
    const owner = group({ nextOwner: 'm-2' });
    expect(owner.nextOwner).toBe('m-2');
    expect(leaveWords(leaveAskerOf(owner))).toBe(LEAVING_COPY.ownerWithOthers('Bob'));
  });

  it('reads an answer with no `nextOwner` (or null) as none', () => {
    expect(group().nextOwner).toBeUndefined();
    expect(leaveAskerOf(group()).nextOwner).toBeNull();
    expect(leaveAskerOf(group({ nextOwner: null })).nextOwner).toBeNull();
    expect(GroupSchema.safeParse(groupBody({ nextOwner: '' })).success).toBe(false);
  });

  it('gives a member the member’s words, whatever `nextOwner` says', () => {
    const asMember = group({
      role: 'member',
      nextOwner: 'm-2',
      members: [
        { memberId: 'm-1', displayName: 'Tom', role: 'owner', joinedAt: 'x', you: false },
        { memberId: 'm-2', displayName: 'Bob', role: 'member', joinedAt: 'x', you: true },
      ],
    });
    expect(leaveAskerOf(asMember).nextOwner).toBeNull();
    expect(leaveWords(leaveAskerOf(asMember))).toBe(LEAVING_COPY.member);
  });

  it('lets the owner remove anyone but themselves, and a member nobody', () => {
    expect(removableOf(group()).map((member) => member.displayName)).toEqual(['Bob', 'Sean']);
    expect(removableOf(group({ role: 'member' }))).toEqual([]);
  });

  it('names the member a removal is for while they are listed; never the owner themselves', () => {
    expect(memberNamed(group(), 'm-2')?.displayName).toBe('Bob');
    expect(memberNamed(group(), 'm-1')).toBeNull();
    expect(memberNamed(group(), 'gone')).toBeNull();
    expect(memberNamed(group(), null)).toBeNull();
  });
});
