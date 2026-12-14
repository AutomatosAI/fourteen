// The open chat's poll (poll.ts): one schedule (every 5 s while reads go, doubling to 60 s after
// failed reads, back to 5 s on the first good one), and a catch-up that asks again at once from
// the `after` each page brought, never the same cursor twice.

import { describe, expect, it } from 'vitest';

import { catchUp, MORE_MOST, nextPollWait, POLL_MOST_MS, POLL_MS } from '../poll';
import { PageSchema, type Page } from '../schemas';
import { message, page } from './fixtures';

describe('the poll’s schedule', () => {
  it('polls every 5 s while reads go', () => {
    expect(POLL_MS).toBe(5_000);
    expect(nextPollWait(POLL_MS, 'ok')).toBe(POLL_MS);
  });

  it('doubles the wait after each failed read, to a ceiling of 60 s', () => {
    const waits: number[] = [];
    let wait = POLL_MS;
    for (let failed = 0; failed < 6; failed += 1) {
      wait = nextPollWait(wait, 'failed');
      waits.push(wait);
    }
    expect(waits).toEqual([10_000, 20_000, 40_000, 60_000, 60_000, 60_000]);
    expect(POLL_MOST_MS).toBe(60_000);
  });

  it('goes back to 5 s on the first good read', () => {
    expect(nextPollWait(POLL_MOST_MS, 'ok')).toBe(POLL_MS);
    expect(nextPollWait(40_000, 'ok')).toBe(POLL_MS);
  });
});

type Run = Readonly<{ asked: (string | null)[]; applied: Page[]; startedAt: number[] }>;

function fakeReads(pages: readonly Page[], alive: () => boolean = () => true) {
  const run: Run = { asked: [], applied: [], startedAt: [] };
  let clock = 1_000;
  let next = 0;
  const input = {
    read: ({ after }: { after: string }) => {
      run.asked.push(after);
      const answer = pages[next];
      next += 1;
      return answer === undefined ? Promise.reject(new Error('offline')) : Promise.resolve(answer);
    },
    apply: (each: Page, startedAt: number) => {
      run.applied.push(each);
      run.startedAt.push(startedAt);
    },
    alive,
    now: () => (clock += 10),
  };
  return { run, input };
}

const more = (id: string, after: string) =>
  PageSchema.parse(page([message(id, 1)], { after, more: true }));
const last = (id: string, after: string) => PageSchema.parse(page([message(id, 1)], { after }));

describe('a poll’s catch-up', () => {
  it('asks again at once from the after each page brought, never the same cursor twice', async () => {
    const { run, input } = fakeReads([more('a', 'a-2'), more('b', 'a-3'), last('c', 'a-4')]);
    await catchUp({ ...input, from: 'a-1' });
    expect(run.asked).toEqual(['a-1', 'a-2', 'a-3']);
    expect(run.applied).toHaveLength(3);
    expect(run.startedAt).toEqual([1_010, 1_020, 1_030]);
  });

  it('asks at most a few times in one poll', async () => {
    const pages = Array.from({ length: MORE_MOST + 2 }, (_, at) => more(`m${at}`, `a-${at + 2}`));
    const { run, input } = fakeReads(pages);
    await catchUp({ ...input, from: 'a-1' });
    expect(run.asked).toHaveLength(MORE_MOST);
  });

  it('keeps the cursor when a page that says more brings none', async () => {
    const noCursor = PageSchema.parse(page([], { after: null, more: true }));
    const { run, input } = fakeReads([noCursor, last('b', 'a-2')]);
    await catchUp({ ...input, from: 'a-1' });
    expect(run.asked).toEqual(['a-1', 'a-1']);
  });

  it('reads nothing before the newest page, or once the chat has gone', async () => {
    const first = fakeReads([last('a', 'a-2')]);
    await catchUp({ ...first.input, from: null });
    expect(first.run.asked).toEqual([]);
    const gone = fakeReads([last('a', 'a-2')], () => false);
    await catchUp({ ...gone.input, from: 'a-1' });
    expect(gone.run.asked).toEqual([]);
  });

  it('applies nothing that arrives after the chat has gone', async () => {
    let alive = true;
    const { run, input } = fakeReads([more('a', 'a-2')], () => alive);
    const reading = catchUp({
      ...input,
      from: 'a-1',
      read: (at) => {
        alive = false;
        return input.read(at);
      },
    });
    await reading;
    expect(run.asked).toEqual(['a-1']);
    expect(run.applied).toEqual([]);
  });

  it('throws what a failed read throws, after applying what came before it', async () => {
    const { run, input } = fakeReads([more('a', 'a-2')]);
    await expect(catchUp({ ...input, from: 'a-1' })).rejects.toThrow('offline');
    expect(run.applied).toHaveLength(1);
    expect(run.asked).toEqual(['a-1', 'a-2']);
  });
});
