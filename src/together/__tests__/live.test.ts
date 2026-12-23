// The room's stream: `changed` reads again, at most once in 2 seconds; a stream that drops is told
// to the state, which falls back to reading; an older server is offered nothing.

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { ApiError } from '../../api/errors';
import { liveRetryable } from '../../chat/live-api';
import { isLiveUp, LIVE_CLOSED, nextLive } from '../../chat/live-machine';
import { sharedOffered } from '../../consent/health';
import type { Me } from '../../onboarding/me';
import {
  READ_BESIDE_STREAM_MS,
  READ_GAP_MS,
  READ_WITHOUT_STREAM_MS,
  readEvery,
  readRoomLive,
  readThrottle,
} from '../live';
import { sourceOf } from '../source';

async function* chunksOf(chunks: readonly string[], then: Error | null) {
  yield* chunks;
  if (then !== null) throw then;
}

function streamOf(chunks: readonly string[], then: Error | null = null) {
  const stream = vi.fn(async () => ({ chunks: () => chunksOf(chunks, then) }));
  return { client: { stream } as never, stream };
}

const read = (client: never, onOpen = vi.fn(), onChanged = vi.fn()) =>
  readRoomLive(client, { id: 'r-1', signal: new AbortController().signal, onOpen, onChanged });

describe('the stream', () => {
  it('opens the room’s own and says each change, passing over the keep lines', async () => {
    const { client, stream } = streamOf([
      'event: changed\ndata: {}\n\n: keep\n\n',
      'event: chan',
      'ged\ndata: {}\n\n',
    ]);
    const onOpen = vi.fn();
    const onChanged = vi.fn();
    await read(client, onOpen, onChanged);
    expect(stream).toHaveBeenCalledWith(
      expect.objectContaining({ path: '/v1/together/{id}/live' }),
      expect.objectContaining({ params: { id: 'r-1' } }),
    );
    expect(onOpen).toHaveBeenCalledOnce();
    expect(onChanged).toHaveBeenCalledTimes(2);
  });

  it('that drops is no longer up, and opens again; a room gone is not asked again', async () => {
    const dropped = new ApiError('stream');
    await expect(read(streamOf([], dropped).client)).rejects.toBe(dropped);
    const opening = nextLive(LIVE_CLOSED, { type: 'show' });
    const open = nextLive(opening, { type: 'opened' });
    const waiting = nextLive(open, {
      type: 'failed',
      retry: liveRetryable(dropped),
      steady: false,
    });
    expect([isLiveUp(open), waiting.status]).toEqual([true, 'waiting']);
    expect(liveRetryable(new ApiError('not_found', { status: 404 }))).toBe(false);
  });
});

describe('reading on the clock', () => {
  it('is every 5 seconds with no stream, seldom beside one, and never off screen', () => {
    expect(readEvery(true, false)).toBe(READ_WITHOUT_STREAM_MS);
    expect(READ_WITHOUT_STREAM_MS).toBe(5_000);
    expect(readEvery(true, true)).toBe(READ_BESIDE_STREAM_MS);
    expect(readEvery(false, false)).toBe(false);
  });

  it('under a limit is when it lifts, stream or no stream, and still never off screen', () => {
    expect(readEvery(true, false, 12_000)).toBe(12_000);
    expect(readEvery(true, true, 12_000)).toBe(12_000);
    expect(readEvery(false, true, 12_000)).toBe(false);
  });
});

describe('reading when it says so', () => {
  beforeEach(() => vi.useFakeTimers({ now: 10_000 }));
  afterEach(() => vi.useRealTimers());

  it('reads at once, then at most once in the gap, and never loses the last change', () => {
    const reads = vi.fn();
    const throttle = readThrottle(reads);
    throttle.ask();
    throttle.ask();
    throttle.ask();
    expect(reads).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(READ_GAP_MS);
    expect(reads).toHaveBeenCalledTimes(2);
    vi.advanceTimersByTime(READ_GAP_MS * 3);
    expect(reads).toHaveBeenCalledTimes(2);
  });

  it('reads nothing once stopped', () => {
    const reads = vi.fn();
    const throttle = readThrottle(reads);
    throttle.ask();
    throttle.ask();
    throttle.stop();
    vi.advanceTimersByTime(READ_GAP_MS * 3);
    expect(reads).toHaveBeenCalledTimes(1);
  });
});

describe('what is offered', () => {
  it('is nothing on a server before training together', () => {
    const before = { agreed: true, current: '2027-03' } as unknown as Me['consent'];
    expect(sharedOffered(before)).toBe(false);
    expect(sharedOffered({ ...before, shared: false })).toBe(true);
  });

  it('is a workout the server holds, never a draft not saved', () => {
    const input = { type: 'strength' as const, workout: {} as never };
    expect(sourceOf({ ...input, itemId: null })).toBeNull();
    expect(sourceOf({ ...input, itemId: 'trainer-full-body-twenty' })).toEqual({
      type: 'library',
      id: 'trainer-full-body-twenty',
    });
    const uuid = '5b0f2c1e-0000-4000-8000-000000000020';
    expect(sourceOf({ ...input, itemId: uuid })).toEqual({ type: 'book', id: uuid });
    const programme = { id: uuid, session: 2, weeks: 4 };
    expect(sourceOf({ ...input, itemId: null, programme })).toEqual({
      type: 'programme',
      id: uuid,
      session: 2,
    });
  });
});
