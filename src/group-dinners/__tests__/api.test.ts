// A group's dinners' calls: what each asks, and how its answer is read.

import { describe, expect, it } from 'vitest';

import examples from '../../../server/contract/group-dinners.json';
import { fakeServer, refused } from '../../onboarding/__tests__/fake-server';
import {
  addToList,
  readGroupDinners,
  shareDinners,
  stopSharingDinners,
  takeOffList,
  tickOnList,
} from '../api';

const WEEK = examples.answer.week;
const PATH = `/v1/groups/current/dinners/${WEEK}`;
const DONE = { status: 204, body: undefined };

describe('a group’s dinners’ calls', () => {
  it('share with no dinners in the body, and read them back', async () => {
    const server = fakeServer({
      [`PUT ${PATH}`]: { status: 200, body: examples.answer },
      [`GET ${PATH}`]: { status: 200, body: examples.answer },
    });
    const shared = { kind: 'shared', ...examples.answer };
    expect(await shareDinners(server.client, WEEK, false)).toEqual(shared);
    expect(await readGroupDinners(server.client, WEEK)).toEqual(shared);
    expect(server.bodies()).toEqual([{ replace: false }, undefined]);
  });

  it('read none for a week with none, and fail with any other code', async () => {
    const none = fakeServer({ [`GET ${PATH}`]: refused(404, 'not_found') });
    expect(await readGroupDinners(none.client, WEEK)).toEqual({ kind: 'none' });
    const gone = fakeServer({ [`GET ${PATH}`]: refused(404, 'no_group') });
    await expect(readGroupDinners(gone.client, WEEK)).rejects.toMatchObject({ code: 'no_group' });
  });

  it('tick, add and take off one thing, and stop sharing', async () => {
    const server = fakeServer({
      [`PUT ${PATH}/list/i-1`]: { status: 200, body: examples.item },
      [`POST ${PATH}/list`]: { status: 201, body: examples.item },
      [`DELETE ${PATH}/list/i-1`]: DONE,
      [`DELETE ${PATH}`]: DONE,
    });
    const tick = { ticked: true, at: '2027-02-01T17:20:11.000Z' };
    const added = { aisle: 'other', item: 'Dishwasher tablets', amount: null } as const;
    expect(await tickOnList(server.client, WEEK, 'i-1', tick)).toEqual(examples.item.item);
    expect(await addToList(server.client, WEEK, added)).toEqual(examples.item.item);
    await takeOffList(server.client, WEEK, 'i-1');
    await stopSharingDinners(server.client, WEEK);
    expect(server.bodies()).toEqual([tick, added, undefined, undefined]);
  });
});
