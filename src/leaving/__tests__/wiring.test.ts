// Leaving, wired (US-119, US-120): the gate's watch on the person's group (no-longer-in.ts: a group
// the phone saw that the server no longer answers is cleared, and "You're no longer in {group}."
// is said unless the person left it themselves here), the client watched for 404 no_group, and
// what Group settings reads from the group (for-you.ts: the leave words' asker with `nextOwner`,
// and whom the owner may remove).

import { readFileSync } from 'node:fs';
import path from 'node:path';

import { describe, expect, it } from 'vitest';

import { groupBody } from '../../group/__tests__/fixtures';
import { GroupSchema } from '../../group/schemas';
import { leaveAskerOf, memberNamed, removableOf } from '../../group/settings/for-you';
import { fakeServer, refused } from '../../onboarding/__tests__/fake-server';
import {
  LastGroupSchema,
  joinedOne,
  noticeAfter,
  watchGroups,
  type GroupNotice,
} from '../no-longer-in';
import { LEAVING_COPY } from '../strings';
import { isNoGroup, watchNoGroup } from '../watch-no-group';
import { leaveWords } from '../words';

const LADS = Object.freeze({ id: 'g-1', name: 'January, lads' });
const OTHER = Object.freeze({ id: 'g-2', name: 'Sunday League' });

// PRD-003 US-301 changed the watch: it reads the list of the person's groups, and a group the
// phone saw that the server no longer answers is lost (cleared, and told unless left here) even
// when another group came at the same read. Before, one group taking another's place said nothing.
describe('the gate’s watch on the groups', () => {
  const lost = (group: typeof LADS, chosen: boolean) => ({
    id: group.id,
    name: group.name,
    tell: !chosen,
    clear: !chosen,
  });

  it('changes nothing while the groups are the ones the phone saw, or there are none either way', () => {
    expect(watchGroups([LADS], [LADS], null)).toEqual({ kind: 'same' });
    expect(watchGroups([], [], null)).toEqual({ kind: 'same' });
    expect(watchGroups([LADS, OTHER], [LADS, OTHER], null)).toEqual({ kind: 'same' });
  });

  it('keeps groups it had not seen: a first read, a new group, a new name', () => {
    expect(watchGroups([], [LADS], null)).toEqual({ kind: 'changed', seen: [LADS], lost: [] });
    expect(watchGroups([LADS], [LADS, OTHER], null)).toEqual({
      kind: 'changed',
      seen: [LADS, OTHER],
      lost: [],
    });
    const renamed = { ...LADS, name: 'February, lads' };
    expect(watchGroups([LADS], [renamed], null)).toEqual({
      kind: 'changed',
      seen: [renamed],
      lost: [],
    });
  });

  it('a removal: clears that group and says "You’re no longer in {group}."', () => {
    expect(watchGroups([LADS], [], null)).toEqual({
      kind: 'changed',
      seen: [],
      lost: [lost(LADS, false)],
    });
    expect(LEAVING_COPY.noLongerIn('January, lads')).toBe('You’re no longer in January, lads.');
  });

  it('a removal from one of two: only that group is lost; the other stays', () => {
    expect(watchGroups([LADS, OTHER], [OTHER], null)).toEqual({
      kind: 'changed',
      seen: [OTHER],
      lost: [lost(LADS, false)],
    });
    // one group lost while another came at the same read is still lost
    expect(watchGroups([LADS], [OTHER], null)).toMatchObject({ lost: [lost(LADS, false)] });
  });

  it('the person’s own leaving here: nothing said, nothing more to clear', () => {
    expect(watchGroups([LADS], [], 'g-1')).toMatchObject({ lost: [lost(LADS, true)] });
    // a mark for another group does not hide this one
    expect(watchGroups([LADS], [], 'g-2')).toMatchObject({ lost: [lost(LADS, false)] });
  });

  it('a group left here, joined again and then lost to a removal is told and cleared', () => {
    const NONE: GroupNotice = { line: null, leftHere: null };
    // the person leaves on this phone: the mark, then the read with no group
    const marked: GroupNotice = { ...NONE, leftHere: LADS.id };
    const left = watchGroups([LADS], [], marked.leftHere);
    expect(left).toMatchObject({ lost: [{ tell: false, clear: false }] });
    const afterLeaving = noticeAfter(marked, left, joinedOne([LADS], left));
    expect(afterLeaving).toEqual(marked);
    // they join the same group again: the mark ends with the line
    const joined = watchGroups([], [LADS], afterLeaving.leftHere);
    const afterJoining = noticeAfter(afterLeaving, joined, joinedOne([], joined));
    expect(afterJoining).toEqual(NONE);
    // the owner removes them: said, and the phone cleared
    const removed = watchGroups([LADS], [], afterJoining.leftHere);
    expect(removed).toMatchObject({ lost: [{ tell: true, clear: true }] });
    expect(noticeAfter(afterJoining, removed)).toEqual({ line: 'January, lads', leftHere: null });
  });

  it('the notice: a group joined ends the line, a step that changes nothing keeps it', () => {
    const told: GroupNotice = { line: 'January, lads', leftHere: null };
    expect(noticeAfter(told, { kind: 'same' })).toEqual(told);
    const came = watchGroups([], [OTHER], null);
    expect(noticeAfter(told, came, joinedOne([], came))).toEqual({ line: null, leftHere: null });
    // their own leaving of another group says nothing and leaves an earlier line standing
    const own = watchGroups([LADS, OTHER], [LADS], 'g-2');
    expect(noticeAfter({ line: 'January, lads', leftHere: 'g-2' }, own)).toEqual({
      line: 'January, lads',
      leftHere: 'g-2',
    });
  });

  it('reads the phone’s entry with zod: one group (an older app’s), a list, or none', () => {
    expect(LastGroupSchema.parse(LADS)).toEqual([LADS]);
    expect(LastGroupSchema.parse([LADS, OTHER])).toEqual([LADS, OTHER]);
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

describe('the weight share of a group left (PRD-003 US-301)', () => {
  it('goes with the group, from both ways out: leaving, and being told on another phone', () => {
    for (const file of ['use-leaving.ts', 'use-no-longer-in.ts']) {
      const text = readFileSync(path.resolve(__dirname, '..', file), 'utf8');
      expect(text, file).toContain('forgetShare: forgetGroupShare');
    }
  });
});

describe('what the league and the goal keep for a group left (PRD-004 US-408, US-410)', () => {
  it('goes with the group, from both ways out', () => {
    for (const file of ['use-leaving.ts', 'use-no-longer-in.ts']) {
      const text = readFileSync(path.resolve(__dirname, '..', file), 'utf8');
      expect(text, file).toMatch(/alsoClear: \[.*\.\.\.groupSteps\(/);
    }
    const steps = readFileSync(path.resolve(__dirname, '../group-steps.ts'), 'utf8');
    expect(steps).toContain('forgetLeagueAsk(groupId)');
    expect(steps).toContain('forgetGoalSent(groupId)');
    expect(steps).toContain('forgetGroupTicks(groupId)');
  });
});
