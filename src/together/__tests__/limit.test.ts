// A limit on a room's calls: waited out and sent again while the session is still the phone's, and
// said when it is too long, names no time, or goes on.

import { describe, expect, it, vi } from 'vitest';

import { ApiError } from '../../api/errors';
import { LIMIT_UNKNOWN_WAIT_MS } from '../../api/query-client';
import { liftsAt, pastLimits, WRITE_TRIES, WRITE_WAIT_MOST_MS } from '../limit';

const NOW = 1_000_000;
const limited = (ms: number) => new ApiError('limit', { status: 429, retryAt: NOW + ms });
const here = () => true;

const ports = () => ({ now: () => NOW, wait: vi.fn(async () => undefined) });

describe('a room’s write under a limit', () => {
  it('waits until it lifts, then is sent again', async () => {
    const at = ports();
    const call = vi.fn(async () => 'room').mockRejectedValueOnce(limited(6_000));
    expect(await pastLimits(here, call, at)).toBe('room');
    expect(at.wait).toHaveBeenCalledWith(6_000);
    expect(call).toHaveBeenCalledTimes(2);
  });

  it.each([
    ['that lifts too late', limited(WRITE_WAIT_MOST_MS + 1)],
    ['that named no time', new ApiError('limit', { status: 429 })],
    ['that is none', new ApiError('conflict', { status: 409, code: 'too_late' })],
  ])('is not sent again for one %s', async (_name, error) => {
    const at = ports();
    const call = vi.fn(async () => Promise.reject(error));
    await expect(pastLimits(here, call, at)).rejects.toBe(error);
    expect(call).toHaveBeenCalledOnce();
    expect(at.wait).not.toHaveBeenCalled();
  });

  it('is sent a few times at most', async () => {
    const call = vi.fn(async () => Promise.reject(limited(1)));
    await expect(pastLimits(here, call, ports())).rejects.toMatchObject({ kind: 'limit' });
    expect(call).toHaveBeenCalledTimes(WRITE_TRIES);
  });

  it('is not sent once the person has left meanwhile', async () => {
    const call = vi.fn(async () => Promise.reject(limited(1)));
    await expect(pastLimits(() => false, call, ports())).rejects.toMatchObject({ kind: 'limit' });
    expect(call).toHaveBeenCalledOnce();
  });
});

describe('when a limit lifts', () => {
  it('is what the server named, a minute when it named none, and nothing for another failure', () => {
    expect(liftsAt(limited(5), NOW)).toBe(NOW + 5);
    expect(liftsAt(new ApiError('limit'), NOW)).toBe(NOW + LIMIT_UNKNOWN_WAIT_MS);
    expect(liftsAt(new ApiError('network'), NOW)).toBeNull();
  });
});
