// The draft's deadline (drafts/deadline.ts): what a stream gives passes through, and a stream that
// gives nothing by the deadline is cut with a timeout, without waiting on the stuck read.

import { describe, expect, it } from 'vitest';

import { AutomatosError } from '../../automatos/index.js';
import { DRAFT_DEADLINE_MS } from '../deadline.js';
import { TURN_LEASE_MS } from '../../chat/turn-guard.js';
import { within } from '../deadline.js';

async function all<T>(source: AsyncIterable<T>): Promise<T[]> {
  const seen: T[] = [];
  for await (const item of source) seen.push(item);
  return seen;
}

async function* three(): AsyncGenerator<number> {
  for (const item of [1, 2, 3]) yield await Promise.resolve(item);
}

describe('within', () => {
  it('passes every item of a stream that ends in time', async () => {
    expect(await all(within(three(), 1000))).toEqual([1, 2, 3]);
  });

  it('cuts a stream stuck in a read with a timeout, and tells it to stop', async () => {
    let stopped = false;
    const stuck: AsyncIterable<number> = {
      [Symbol.asyncIterator]: () => ({
        next: () => new Promise<IteratorResult<number>>(() => undefined),
        return: () => {
          stopped = true;
          return Promise.resolve({ done: true, value: undefined });
        },
      }),
    };
    const failure = await all(within(stuck, 20)).catch((error: unknown) => error);
    expect(failure).toBeInstanceOf(AutomatosError);
    expect((failure as AutomatosError).kind).toBe('timeout');
    expect(stopped).toBe(true);
  });

  it('ends a whole draft well inside the turn’s lease', () => {
    expect(DRAFT_DEADLINE_MS).toBeLessThan(TURN_LEASE_MS);
  });
});
