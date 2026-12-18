// What was told, kept true on the phone (PRD-004 US-403): a telling whose answer was lost stays told
// and can be taken back; the told nights read from the server win over the phone's, whatever phone or
// session told them, and never touch one kept to yourself; and no answer that comes after the person
// left writes anything (store.ts).

import { readFileSync } from 'node:fs';
import path from 'node:path';

import { beforeEach, describe, expect, it } from 'vitest';

import { createApiClient } from '../../api/client';
import { fakeTransport, jsonReply, reply, SERVER } from '../../api/__tests__/fake-transport';
import { ALWAYS_LIVE, advanceGeneration, liveInSession } from '../../session/generation';
import { keepToMyself, takeBack, tellGroup, type NightPorts } from '../change';
import { afterToldRead, type BigNight, type Nights } from '../nights';
import { openNights, type NightsEntry } from '../store';
import { followTold } from '../told';

const TODAY = '2027-01-17';
const SATURDAY = '2027-01-23';
const PATH = `/v1/big-nights/${SATURDAY}`;
const MATCH = { date: SATURDAY, kind: 'match' } as const;
const night = (date: string, over: Partial<BigNight> = {}): BigNight => ({
  date,
  kind: 'match',
  told: 'you',
  groupId: null,
  at: 1_000,
  ...over,
});
const told = (date: string, over: Partial<BigNight> = {}) =>
  night(date, { told: 'group', groupId: 'g-1', ...over });
const sent = (date: string, kind = 'match', groupId = 'g-1') => ({ date, kind, groupId });

type Reply = ReturnType<typeof reply>;
type Answer = (call: string) => Reply | Promise<Reply>;

const phone = { kept: null as Nights, clock: 5_000 };
const entry: NightsEntry = {
  get: () => phone.kept,
  set: (next) => {
    phone.kept = next;
  },
};
const nights = () => phone.kept?.nights ?? [];

beforeEach(() => {
  phone.kept = null;
  phone.clock = 5_000;
});

/** The phone's own store over a server that answers as told, for the session given. */
function over(answer: Answer, live = ALWAYS_LIVE, owner = 'person-1') {
  const callOf = (request: { method: string; url: string }) =>
    `${request.method} ${new URL(request.url).pathname}`;
  const transport = fakeTransport((request) => answer(callOf(request)));
  const client = createApiClient({ server: SERVER, getToken: async () => 'token', transport });
  const store = openNights(entry, owner, live);
  const now = () => (phone.clock += 1);
  const ports: NightPorts = { ...store, client, today: TODAY, now };
  return {
    ports,
    calls: () => transport.calls.map(callOf),
    follow: () => followTold({ client, store, today: TODAY, now }),
  };
}

/** An answer held until the test lets it go. */
function held() {
  let go: (answer: Reply) => void = () => undefined;
  const answer = new Promise<Reply>((resolve) => {
    go = resolve;
  });
  return { answer, go: (value: Reply) => go(value) };
}

describe('a telling whose answer was lost', () => {
  const LOST: readonly (readonly [string, Answer])[] = [
    ['no signal', () => Promise.reject(new TypeError('Network request failed'))],
    ['a timeout the server answered', () => reply(408)],
    ['a server error', () => reply(502)],
  ];

  it.each(LOST)('stays told, and can be taken back: %s', async (_, lost) => {
    const { ports, calls } = over((call) => (call.startsWith('PUT') ? lost(call) : reply(204)));
    await expect(tellGroup(ports, MATCH, 'g-1')).rejects.toBeDefined();
    expect(nights()).toMatchObject([{ told: 'group', groupId: 'g-1' }]);
    await takeBack(ports, SATURDAY);
    expect(calls().at(-1)).toBe(`DELETE ${PATH}`);
    expect(nights()).toEqual([]);
  });

  it('is taken back first when it is then kept to yourself', async () => {
    const { ports, calls } = over((call) => reply(call.startsWith('PUT') ? 500 : 204));
    await expect(tellGroup(ports, MATCH, 'g-1')).rejects.toBeDefined();
    await keepToMyself(ports, MATCH);
    expect(calls().at(-1)).toBe(`DELETE ${PATH}`);
    expect(nights()).toMatchObject([{ told: 'you' }]);
  });

  it('is written down before the server is asked', async () => {
    const waiting = held();
    const { ports } = over(() => waiting.answer);
    const telling = tellGroup(ports, MATCH, 'g-1');
    expect(nights()).toMatchObject([{ told: 'group' }]);
    waiting.go(reply(204));
    await telling;
    expect(nights()).toHaveLength(1);
  });

  it('is still told when a read of the told ones ended meanwhile, without it', async () => {
    const waiting = held();
    const { ports, follow } = over((call) =>
      call.startsWith('PUT') ? waiting.answer : jsonReply(200, { nights: [] }),
    );
    const telling = tellGroup(ports, MATCH, 'g-1');
    await follow();
    expect(nights()).toEqual([]);
    waiting.go(reply(500));
    await expect(telling).rejects.toBeDefined();
    expect(nights()).toMatchObject([{ told: 'group' }]);
  });
});

describe('the told nights, as the server has them', () => {
  const READ = { readAt: 5_000, today: TODAY };

  it('come to this phone, over one it had as only yours on that date', () => {
    const kept = [night(SATURDAY), night('2027-01-20')];
    expect(afterToldRead(kept, [sent(SATURDAY, 'wedding', 'g-2')] as never, READ)).toEqual([
      night('2027-01-20'),
      { date: SATURDAY, kind: 'wedding', told: 'group', groupId: 'g-2', at: 5_000 },
    ]);
  });

  it('drop a told one the server does not have, from today on, and never a private one', () => {
    const kept = [told('2027-01-16'), told(TODAY), night('2027-01-20'), told(SATURDAY)];
    expect(afterToldRead(kept, [], READ).map((each) => each.date)).toEqual([
      '2027-01-16',
      '2027-01-20',
    ]);
  });

  it('leave one written down after the read began', () => {
    const kept = [told(TODAY, { at: 6_000 }), night(SATURDAY, { at: 6_000 })];
    expect(afterToldRead(kept, [sent(SATURDAY)] as never, READ)).toBe(kept);
  });

  it('change nothing when they say the same', () => {
    const kept = [told(SATURDAY)];
    expect(afterToldRead(kept, [sent(SATURDAY)] as never, READ)).toBe(kept);
  });

  it('are read in one call that names no group and says nothing of a private night', async () => {
    phone.kept = { owner: 'person-1', nights: [night('2027-01-20')] };
    const { follow, calls } = over(() =>
      jsonReply(200, { nights: [sent(SATURDAY, 'rave'), sent(TODAY)] }),
    );
    await expect(follow()).resolves.toBe(true);
    expect(calls()).toEqual(['GET /v1/big-nights']);
    expect(nights().map((each) => [each.date, each.kind, each.told])).toEqual([
      [TODAY, 'match', 'group'],
      ['2027-01-20', 'match', 'you'],
      [SATURDAY, 'other', 'group'],
    ]);
  });

  it('are read again when a night was taken back while the read was under way', async () => {
    phone.kept = { owner: 'person-1', nights: [told(SATURDAY)] };
    const first = held();
    let reads = 0;
    const { ports, follow } = over((call) => {
      if (call.startsWith('DELETE')) return reply(204);
      reads += 1;
      return reads === 1 ? first.answer : jsonReply(200, { nights: [] });
    });
    const following = follow();
    await takeBack(ports, SATURDAY);
    first.go(jsonReply(200, { nights: [sent(SATURDAY)] }));
    await expect(following).resolves.toBe(true);
    expect(reads).toBe(2);
    expect(nights()).toEqual([]);
  });

  it('not read (an older server, no signal, an answer that does not fit) change nothing', async () => {
    const kept = { owner: 'person-1', nights: [told(SATURDAY), night(TODAY)] };
    const failures: readonly Answer[] = [
      () => reply(404),
      () => Promise.reject(new TypeError('Network request failed')),
      () => jsonReply(200, { nights: [{ date: 'soon' }] }),
    ];
    for (const failure of failures) {
      phone.kept = kept;
      await expect(over(failure).follow()).rejects.toBeDefined();
      expect(phone.kept).toBe(kept);
    }
  });

  it('are read on the week screen and wherever one is marked', () => {
    const read = (file: string) => readFileSync(path.resolve(__dirname, '..', file), 'utf8');
    for (const file of ['WeekNights.tsx', 'BigNightForm.tsx'])
      expect(read(file)).toContain('const settled = useFollowTold(today)');
    expect(read('BigNightForm.tsx')).toContain(
      'settled ? BIG_NIGHT_COPY.markedJustMe : BIG_NIGHT_COPY.onThisPhone',
    );
  });
});

describe('an answer after the person left', () => {
  const session = { id: 'session-1' as string | null };
  beforeEach(() => {
    session.id = 'session-1';
  });
  const live = () => liveInSession(() => session.id);
  const clear = () => {
    advanceGeneration();
    phone.kept = null;
  };

  it('to a telling writes nothing: the cleared phone stays empty', async () => {
    for (const status of [204, 409, 500]) {
      const waiting = held();
      const { ports } = over(() => waiting.answer, live());
      const telling = tellGroup(ports, MATCH, 'g-1').catch(() => undefined);
      expect(nights()).toHaveLength(1);
      clear();
      waiting.go(reply(status));
      await telling;
      expect(phone.kept).toBeNull();
    }
  });

  it('to a read writes nothing, and counts as not read', async () => {
    const waiting = held();
    const { follow } = over(() => waiting.answer, live());
    const following = follow();
    clear();
    waiting.go(jsonReply(200, { nights: [sent(SATURDAY)] }));
    await expect(following).resolves.toBe(false);
    expect(phone.kept).toBeNull();
  });

  it('never replaces the next person’s nights, even before the phone was cleared', async () => {
    const waiting = held();
    const { ports } = over(() => waiting.answer, live());
    const telling = tellGroup(ports, MATCH, 'g-1');
    session.id = 'session-2';
    const next: Nights = { owner: 'person-2', nights: [night(TODAY)] };
    phone.kept = next;
    waiting.go(reply(204));
    await telling;
    expect(phone.kept).toBe(next);
  });

  it('is never live for work started with nobody signed in', () => {
    expect(liveInSession(() => null)()).toBe(false);
  });

  it('every write of the hooks goes through the store that checks', () => {
    const hooks = readFileSync(path.resolve(__dirname, '../use-nights.ts'), 'utf8');
    expect(hooks.match(/entry\.set\(/g)).toHaveLength(1); // forgetGroupNights, which only removes
    expect(hooks).toContain('openNights(entry, ownerId, liveInSession(currentSession))');
  });
});
