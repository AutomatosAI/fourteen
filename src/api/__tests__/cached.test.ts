// Reading the cache without asking (src/api/use-cached.ts): it says what changes, and it leaves the
// real question alone. The link to the watch and the widgets' note once read it with skipToken, and a
// refresh of the person, Today or the boards then failed.

import { QueryClient, QueryObserver, skipToken } from '@tanstack/react-query';
import { describe, expect, it, vi } from 'vitest';

import { codeOf } from '../../release/__tests__/support/code';
import { productFiles, readRepoFile } from '../../release/__tests__/support/tree';
import { cachedReader } from '../use-cached';

const KEY = ['me'] as const;

/** A screen that asks for the person, and how many times the server was asked. */
async function asked() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const server = vi.fn(() => Promise.resolve(server.mock.calls.length));
  const leave = new QueryObserver(client, { queryKey: KEY, queryFn: server }).subscribe(() => {});
  await vi.waitFor(() => expect(client.getQueryData(KEY)).toBe(1));
  return { client, server, leave };
}

describe('what the cache holds', () => {
  it('is said as it changes, with when it was read', async () => {
    const { client, leave } = await asked();
    const reader = cachedReader<number>(client, KEY);
    const changed = vi.fn();
    const stop = reader.subscribe(changed);
    expect([reader.data(), reader.updatedAt() > 0]).toEqual([1, true]);
    await client.invalidateQueries({ queryKey: KEY });
    await vi.waitFor(() => expect(changed).toHaveBeenCalled());
    expect(reader.data()).toBe(2);
    stop();
    leave();
  });

  it('is nothing before anybody has read it, and asks nobody', () => {
    const client = new QueryClient();
    const reader = cachedReader(client, KEY);
    reader.subscribe(() => {})();
    expect([reader.data(), reader.updatedAt()]).toEqual([undefined, 0]);
    expect(client.getQueryCache().getAll()).toEqual([]);
  });

  it('leaves the real question to be asked again, which a reader with skipToken does not', async () => {
    const { client, server, leave } = await asked();
    cachedReader(client, KEY).subscribe(() => {});
    await client.invalidateQueries({ queryKey: KEY });
    expect(server).toHaveBeenCalledTimes(2);
    expect(client.getQueryState(KEY)?.status).toBe('success');

    const quiet = vi.spyOn(console, 'error').mockImplementation(() => {});
    new QueryObserver(client, { queryKey: KEY, queryFn: skipToken }).subscribe(() => {});
    await client.invalidateQueries({ queryKey: KEY });
    expect(client.getQueryState(KEY)?.status).toBe('error');
    expect(server).toHaveBeenCalledTimes(2);
    quiet.mockRestore();
    leave();
  });

  it('is read this way everywhere: no product file has skipToken in its code', () => {
    const named = productFiles().filter((file) => readRepoFile(file).includes('skipToken'));
    expect(named.filter((file) => codeOf(file).includes('skipToken'))).toEqual([]);
  });
});
