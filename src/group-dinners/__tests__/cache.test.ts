// A change to the cached week: the server's newer line is put on it, a read it stops is made again,
// and nothing is written once the person has left.

import { QueryClient, QueryObserver } from '@tanstack/react-query';
import { describe, expect, it, vi } from 'vitest';

import examples from '../../../server/contract/group-dinners.json';
import { queryKeys } from '../../api/query-keys';
import { ALWAYS_LIVE } from '../../session/generation';
import { changeCached } from '../cache';
import { GroupDinnersSchema, NO_GROUP_DINNERS, type GroupDinners } from '../schemas';

const place = { week: '2027-02-01', groupId: 'g-1' };
const key = queryKeys.groupDinners(place.week, place.groupId);
const shared = GroupDinnersSchema.parse(examples.answer);

/** A screen's read of the week, which answers only when told to. */
function reading(client: QueryClient) {
  const answers: ((dinners: GroupDinners) => void)[] = [];
  const read = vi.fn(() => new Promise<GroupDinners>((resolve) => answers.push(resolve)));
  const stop = new QueryObserver(client, { queryKey: key, queryFn: read }).subscribe(() => {});
  return { read, answers, stop };
}

describe('a change to the week a phone holds', () => {
  it('reads again when it stopped a read under way, so another’s change is not lost', async () => {
    const client = new QueryClient();
    client.setQueryData(key, shared);
    const screen = reading(client);
    void client.refetchQueries({ queryKey: key });
    expect(client.isFetching({ queryKey: key })).toBe(1);
    await changeCached(client, place, () => NO_GROUP_DINNERS, ALWAYS_LIVE);
    expect(client.getQueryData(key)).toEqual(NO_GROUP_DINNERS);
    expect(client.isFetching({ queryKey: key })).toBe(1);
    screen.stop();
    client.clear();
  });

  it('asks nothing more when no read was under way', async () => {
    const client = new QueryClient();
    client.setQueryData(key, shared);
    await changeCached(client, place, () => NO_GROUP_DINNERS, ALWAYS_LIVE);
    expect(client.isFetching({ queryKey: key })).toBe(0);
    client.clear();
  });

  it('writes nothing once the person has left', async () => {
    const client = new QueryClient();
    await changeCached(
      client,
      place,
      () => NO_GROUP_DINNERS,
      () => false,
    );
    expect(client.getQueryData(key)).toBeUndefined();
  });
});
