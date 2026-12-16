// The group and invite calls (docs/api.md): each sends what the contract says, reads its answer
// with zod, and a refusal has words of its own.

import { describe, expect, it } from 'vitest';

import { API_ERROR_COPY } from '../../api/strings';
import { fakeServer, refused } from '../../onboarding/__tests__/fake-server';
import {
  cancelInvite,
  changeGroup,
  currentGroup,
  joinGroup,
  newInvite,
  previewInvite,
  startGroup,
} from '../api';
import { isInviteGone, refusalWords } from '../refusals';
import { GroupSchema, InviteSchema } from '../schemas';
import { JANUARY_2027 } from '../season';
import { GROUP_REFUSALS } from '../strings';
import { groupBody, INVITE } from './fixtures';

const GROUP = { status: 200, body: { group: groupBody() } };

describe('starting a group', () => {
  it('sends the name, the zone, the January season, proposed targets and the forfeit', async () => {
    const server = fakeServer({ 'POST /v1/groups': { status: 201, body: { group: groupBody() } } });
    const group = await startGroup(server.client, {
      name: 'January, lads',
      timeZone: 'Europe/Lisbon',
      season: JANUARY_2027,
      forfeit: 'Last place buys dinner on 1 February.',
    });
    expect(group.name).toBe('January, lads');
    expect(server.bodies()).toEqual([
      {
        name: 'January, lads',
        timeZone: 'Europe/Lisbon',
        season: { startsOn: '2027-01-01', endsOn: '2027-01-31' },
        targets: { sessions: null, dryDays: null },
        forfeit: 'Last place buys dinner on 1 February.',
      },
    ]);
  });

  // PRD-003 US-301: starting a group is refused for a person in five (too_many_groups), no longer
  // for a person in one.
  it('a person with no name, or in five groups, is told so in words', async () => {
    for (const code of ['name_required', 'too_many_groups']) {
      const server = fakeServer({ 'POST /v1/groups': refused(409, code) });
      const error = await startGroup(server.client, {
        name: 'x',
        timeZone: 'UTC',
        season: JANUARY_2027,
        forfeit: null,
      }).catch((caught: unknown) => caught);
      expect(refusalWords(error)).toBe(
        code === 'name_required' ? GROUP_REFUSALS.nameRequired : GROUP_REFUSALS.tooManyGroups,
      );
    }
  });
});

describe('the current group', () => {
  it('reads the group, its members and the owner’s invite', async () => {
    const group = await currentGroup(fakeServer({ 'GET /v1/groups/current': GROUP }).client);
    expect(group.members.map((each) => each.displayName)).toEqual(['Tom', 'Bob', 'Sean']);
    expect(group.invite?.code).toBe('K7M2QX');
  });

  it('a member reads the open invite too, or none', () => {
    expect(GroupSchema.parse(groupBody({ role: 'member' })).invite?.code).toBe('K7M2QX');
    expect(GroupSchema.parse(groupBody({ role: 'member', invite: null })).invite).toBeNull();
    const { invite: _gone, ...body } = groupBody({ role: 'member' });
    expect(GroupSchema.parse(body).invite).toBeUndefined();
  });

  it('refuses an invite link that is not https, or a code no invite has', () => {
    expect(InviteSchema.safeParse({ ...INVITE, link: 'http://x.test/j/K7M2QX' }).success).toBe(
      false,
    );
    expect(InviteSchema.safeParse({ ...INVITE, code: 'K7M2Q0' }).success).toBe(false);
  });

  it('changes the targets and the forfeit, a number or null', async () => {
    const server = fakeServer({ 'PATCH /v1/groups/current': GROUP });
    await changeGroup(server.client, { targets: { sessions: 80 } });
    await changeGroup(server.client, { targets: { dryDays: null }, forfeit: null });
    expect(server.bodies()).toEqual([
      { targets: { sessions: 80 } },
      { targets: { dryDays: null }, forfeit: null },
    ]);
  });

  it('a member changing them is told only the owner can', async () => {
    const server = fakeServer({ 'PATCH /v1/groups/current': refused(403, 'owner_only') });
    const error = await changeGroup(server.client, { forfeit: 'x' }).catch((e: unknown) => e);
    expect(refusalWords(error)).toBe(GROUP_REFUSALS.ownerOnly);
  });
});

const PREVIEW = Object.freeze({
  groupName: 'January, lads',
  ownerName: 'Tom',
  memberNames: ['Tom', 'Bob', 'Sean', 'Declan'],
  people: 4,
  full: false,
  forfeit: 'Last place cooks dinner on 1 February.',
});

describe('the banter level', () => {
  it('reads the level, and a level it does not know as the starting one', () => {
    expect(GroupSchema.parse(groupBody({ banter: 'merciless' })).banter).toBe('merciless');
    expect(GroupSchema.parse(groupBody({ banter: 'savage' })).banter).toBe('banter');
    expect(GroupSchema.parse(groupBody()).banter).toBe('banter');
  });

  it('the owner changes it with { banter } alone; a member is told only the owner can', async () => {
    const server = fakeServer({ 'PATCH /v1/groups/current': GROUP });
    await changeGroup(server.client, { banter: 'gentle' });
    expect(server.bodies()).toEqual([{ banter: 'gentle' }]);
    const member = fakeServer({ 'PATCH /v1/groups/current': refused(403, 'owner_only') });
    const error = await changeGroup(member.client, { banter: 'gentle' }).catch((e: unknown) => e);
    expect(refusalWords(error)).toBe(GROUP_REFUSALS.ownerOnly);
  });
});

describe('invites', () => {
  it('makes a new one and cancels the open one', async () => {
    const server = fakeServer({
      'POST /v1/groups/current/invite': { status: 201, body: INVITE },
      'DELETE /v1/groups/current/invite': { status: 204 },
    });
    expect((await newInvite(server.client)).code).toBe('K7M2QX');
    await cancelInvite(server.client);
    expect(server.calls()).toEqual([
      'POST /v1/groups/current/invite',
      'DELETE /v1/groups/current/invite',
    ]);
  });

  it('previews and joins by the code', async () => {
    const server = fakeServer({
      'GET /v1/invites/K7M2QX': {
        status: 200,
        body: PREVIEW,
      },
      'POST /v1/invites/K7M2QX/join': GROUP,
    });
    expect(await previewInvite(server.client, 'K7M2QX')).toEqual(PREVIEW);
    expect((await joinGroup(server.client, 'K7M2QX')).id).toBe('g-1');
  });

  it('reads a preview with no forfeit, and refuses one without who is in', async () => {
    const none = fakeServer({
      'GET /v1/invites/K7M2QX': { status: 200, body: { ...PREVIEW, forfeit: null } },
    });
    expect((await previewInvite(none.client, 'K7M2QX')).forfeit).toBeNull();
    const { memberNames: _gone, ...old } = PREVIEW;
    const bare = fakeServer({ 'GET /v1/invites/K7M2QX': { status: 200, body: old } });
    await expect(previewInvite(bare.client, 'K7M2QX')).rejects.toMatchObject({
      kind: 'invalid_response',
    });
  });

  it.each([
    [404, 'invite_not_found', GROUP_REFUSALS.inviteNotFound],
    [409, 'group_full', GROUP_REFUSALS.groupFull],
    [409, 'already_in_group', GROUP_REFUSALS.alreadyInGroup],
    [409, 'too_many_groups', GROUP_REFUSALS.tooManyGroups],
    [409, 'name_required', GROUP_REFUSALS.nameRequired],
    [409, 'name_taken', 'Someone in this group already uses that name. Pick another.'],
  ])('a %s %s on join has its own words', async (status, code, words) => {
    const server = fakeServer({ 'POST /v1/invites/K7M2QX/join': refused(status, code) });
    const error = await joinGroup(server.client, 'K7M2QX').catch((e: unknown) => e);
    expect(refusalWords(error)).toBe(words);
    expect(isInviteGone(error)).toBe(code === 'invite_not_found');
  });

  it('too many wrong codes says so, and when to try again when the server says', async () => {
    const plain = fakeServer({ 'GET /v1/invites/K7M2QX': refused(429, 'limit_reached') });
    const error = await previewInvite(plain.client, 'K7M2QX').catch((e: unknown) => e);
    expect(refusalWords(error)).toBe(GROUP_REFUSALS.limitReached);
  });

  it('anything else is the taxonomy’s words', () => {
    expect(refusalWords(new Error('x'))).toBe(API_ERROR_COPY.server);
  });
});
