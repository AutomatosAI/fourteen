// Leaving and removing (US-119, US-120): the calls the contract names, the words to confirm leaving
// by who is asking, a refusal's words, and what leaving does on the phone after the 204: the
// group's answers, its waiting dry answers and the daily question go; the weight and a feature's
// own store are kept or cleared as said, and no failure stops the rest.

import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import { createQueryClient } from '../../api/query-client';
import { queryKeys } from '../../api/query-keys';
import { fakeServer, refused } from '../../onboarding/__tests__/fake-server';
import { memoryStorage } from '../../storage/encrypted-storage';
import { BIG_NIGHTS_STORAGE_KEY } from '../../big-nights/nights';
import { OUTBOX_STORAGE_KEY } from '../../today/outbox';
import { leaveGroup, removeMember } from '../api';
import { clearGroupFromPhone, GROUP_QUERIES } from '../on-phone';
import { LEAVING_COPY, LEAVING_REFUSALS } from '../strings';
import { leaveCase, leaveWords, leavingRefusal, type LeaveAsker } from '../words';

const member = (memberId: string, displayName: string, you = false) => ({
  memberId,
  displayName,
  you,
});
const SAM = member('m-1', 'Sam', true);
const BOB = member('m-2', 'Bob');
const TOM = member('m-3', 'Tom');

describe('the calls', () => {
  it('leaves with POST /v1/groups/current/leave and no body', async () => {
    const server = fakeServer({ 'POST /v1/groups/current/leave': { status: 204 } });
    await leaveGroup(server.client);
    expect(server.calls()).toEqual(['POST /v1/groups/current/leave']);
    expect(server.bodies()).toEqual([undefined]);
  });

  it('removes a member by their memberId', async () => {
    const server = fakeServer({ 'DELETE /v1/groups/current/members/m-2': { status: 204 } });
    await removeMember(server.client, 'm-2');
    expect(server.calls()).toEqual(['DELETE /v1/groups/current/members/m-2']);
  });

  it('words each refusal', async () => {
    const cases = [
      [refused(404, 'no_group'), LEAVING_REFUSALS.noGroup],
      [refused(403, 'owner_only'), LEAVING_REFUSALS.ownerOnly],
      [refused(404, 'member_not_found'), LEAVING_REFUSALS.memberNotFound],
    ] as const;
    for (const [answer, words] of cases) {
      const server = fakeServer({ 'DELETE /v1/groups/current/members/m-2': answer });
      const error = await removeMember(server.client, 'm-2').catch((caught: unknown) => caught);
      expect(leavingRefusal(error)).toBe(words);
    }
  });
});

describe('the words to confirm leaving, by who is asking', () => {
  const asker = (overrides: Partial<LeaveAsker>): LeaveAsker => ({
    role: 'member',
    members: [BOB, SAM, TOM],
    nextOwner: null,
    ...overrides,
  });

  it('a member: their days and check-ins go, what they wrote stays', () => {
    expect(leaveCase(asker({}))).toBe('member');
    expect(leaveWords(asker({}))).toBe(
      'Your days and check-ins in this group are deleted. What you wrote in the chat stays.',
    );
  });

  it('the owner with others: who takes over, from nextOwner', () => {
    const owner = asker({ role: 'owner', members: [SAM, BOB, TOM], nextOwner: 'm-3' });
    expect(leaveCase(owner)).toBe('ownerWithOthers');
    expect(leaveWords(owner)).toBe('You’re the owner: Tom takes over.');
  });

  it('the owner whose next owner the members do not list names the next one in the list', () => {
    const owner = asker({ role: 'owner', members: [SAM, BOB], nextOwner: 'm-gone' });
    expect(leaveWords(owner)).toBe(LEAVING_COPY.ownerWithOthers('Bob'));
  });

  it('the last member: the group and its chat go with them', () => {
    const last = 'You’re the last one here. The group and its chat go with you.';
    expect(leaveWords(asker({ role: 'owner', members: [SAM], nextOwner: null }))).toBe(last);
    expect(leaveWords(asker({ role: 'owner', members: [SAM, BOB], nextOwner: null }))).toBe(last);
    expect(leaveWords(asker({ role: 'member', members: [SAM] }))).toBe(last);
  });
});

describe('what leaving does on the phone', () => {
  function setup(fail: readonly string[] = []) {
    const queryClient = createQueryClient();
    for (const queryKey of [...GROUP_QUERIES, queryKeys.days('2027-01-01', '2027-01-31')]) {
      queryClient.setQueryData(queryKey, { held: true });
    }
    queryClient.setQueryData(queryKeys.me(), { id: 'me' });
    const store = memoryStorage();
    store.setItem(OUTBOX_STORAGE_KEY, '[]');
    store.setItem('fourteen.weight', '{"kilos":80}');
    const log: string[] = [];
    const step = (name: string) => async () => {
      log.push(name);
      if (fail.includes(name)) throw new Error(name);
    };
    return { queryClient, store, log, step };
  }

  it('clears the group’s answers, its waiting answers and the daily question; keeps the weight', async () => {
    const { queryClient, store, log, step } = setup();
    const failures = await clearGroupFromPhone({
      queryClient,
      storage: () => store,
      cancelReminder: step('reminder'),
      alsoClear: [step('chat')],
    });
    expect(failures).toBe(0);
    for (const queryKey of [...GROUP_QUERIES, queryKeys.days('2027-01-01', '2027-01-31')]) {
      expect(queryClient.getQueryData(queryKey)).toBeUndefined();
    }
    expect(queryClient.getQueryState(queryKeys.me())?.isInvalidated).toBe(true);
    expect(store.getItem(OUTBOX_STORAGE_KEY)).toBeNull();
    expect(store.getItem('fourteen.weight')).toBe('{"kilos":80}');
    expect(log).toEqual(['reminder', 'chat']);
  });

  it('one of several groups: only its answers go; the waiting answers and the question stay', async () => {
    const { queryClient, store, log, step } = setup();
    queryClient.setQueryData(queryKeys.today('g-1'), { held: true });
    queryClient.setQueryData(queryKeys.today('g-2'), { held: true });
    const failures = await clearGroupFromPhone({
      queryClient,
      storage: () => store,
      cancelReminder: step('reminder'),
      alsoClear: [step('chat')],
      groupId: 'g-1',
      othersLeft: true,
    });
    expect(failures).toBe(0);
    expect(queryClient.getQueryData(queryKeys.today('g-1'))).toBeUndefined();
    expect(queryClient.getQueryData(queryKeys.today('g-2'))).toEqual({ held: true });
    expect(store.getItem(OUTBOX_STORAGE_KEY)).toBe('[]');
    expect(log).toEqual(['chat']);
    expect(queryClient.getQueryState(queryKeys.me())?.isInvalidated).toBe(true);
  });

  // PRD-004 US-403: every night goes with the last group; with others left, the ones told to this one
  it('the last group takes every big night with it, the ones kept to themselves too', async () => {
    const { queryClient, store, step } = setup();
    store.setItem(BIG_NIGHTS_STORAGE_KEY, '{"owner":"p","nights":[]}');
    await clearGroupFromPhone({
      queryClient,
      storage: () => store,
      cancelReminder: step('reminder'),
      groupId: 'g-1',
    });
    expect(store.getItem(BIG_NIGHTS_STORAGE_KEY)).toBeNull();
  });

  it('one of several groups takes only the big nights told to it', async () => {
    const { queryClient, store, step } = setup();
    store.setItem(BIG_NIGHTS_STORAGE_KEY, '{"owner":"p","nights":[]}');
    const forgotten: string[] = [];
    await clearGroupFromPhone({
      queryClient,
      storage: () => store,
      cancelReminder: step('reminder'),
      groupId: 'g-1',
      othersLeft: true,
      forgetNights: (groupId) => void forgotten.push(groupId),
    });
    expect(forgotten).toEqual(['g-1']);
    expect(store.getItem(BIG_NIGHTS_STORAGE_KEY)).not.toBeNull();
    for (const file of ['use-leaving.ts', 'use-no-longer-in.ts']) {
      const wired = readFileSync(join(__dirname, '..', file), 'utf8');
      expect(wired, file).toContain('forgetNights: forgetGroupNights');
    }
  });

  it('forgets the group’s share of the percent, and only that group’s', async () => {
    const { queryClient, store, log, step } = setup();
    const forgotten: string[] = [];
    const failures = await clearGroupFromPhone({
      queryClient,
      storage: () => store,
      cancelReminder: step('reminder'),
      groupId: 'g-1',
      othersLeft: true,
      forgetShare: (groupId) => void forgotten.push(groupId),
    });
    expect(failures).toBe(0);
    expect(forgotten).toEqual(['g-1']);
    expect(store.getItem('fourteen.weight')).toBe('{"kilos":80}');
    expect(log).toEqual([]);
  });

  it('a step that fails stops none of the others', async () => {
    const { queryClient, store, log, step } = setup(['reminder', 'chat']);
    const failures = await clearGroupFromPhone({
      queryClient,
      storage: () => store,
      cancelReminder: step('reminder'),
      alsoClear: [step('chat'), step('another')],
    });
    expect(failures).toBe(2);
    expect(log).toEqual(['reminder', 'chat', 'another']);
    expect(store.getItem(OUTBOX_STORAGE_KEY)).toBeNull();
    expect(queryClient.getQueryData(queryKeys.today())).toBeUndefined();
  });

  it('a store that cannot be opened is a failure, and the rest still goes', async () => {
    const { queryClient, log, step } = setup();
    const failures = await clearGroupFromPhone({
      queryClient,
      storage: () => {
        throw new Error('locked');
      },
      cancelReminder: step('reminder'),
    });
    // the two entries that go with the last group, each its own step: the waiting dry answers and
    // the big nights (PRD-004 US-403)
    expect(failures).toBe(2);
    expect(log).toEqual(['reminder']);
  });
});
