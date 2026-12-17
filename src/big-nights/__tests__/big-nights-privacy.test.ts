// A big night kept as "Just me" never leaves the phone (PRD-004 US-403): no request says there is
// one, in its address or its body; only its date goes, in a suggested week's `avoid`, with nothing
// beside it. It is in no query key, no persisted answer and no log line. A told one goes to the
// group named and nowhere else, and changing it to "Just me" takes the telling back.

import { readFileSync } from 'node:fs';
import path from 'node:path';

import { describe, expect, it } from 'vitest';

import { createApiClient } from '../../api/client';
import { fakeTransport, reply, SERVER } from '../../api/__tests__/fake-transport';
import { scopedClient } from '../../group/scoped-client';
import { keySegments, loggedWith, sourceFiles, SRC } from '../../lib/__tests__/phone-only';
import { fakeServer, refused } from '../../onboarding/__tests__/fake-server';
import { askProposal } from '../../week-plan/api';
import { keepToMyself, takeBack, tellGroup, type NightPorts } from '../change';
import { avoidFor, type BigNight } from '../nights';

const TODAY = '2027-01-17';
const MONDAY = '2027-01-18';
const SATURDAY = '2027-01-23';

function phone(answers: Parameters<typeof fakeServer>[0] = {}, first: readonly BigNight[] = []) {
  const server = fakeServer(answers);
  let nights = first;
  const ports: NightPorts = {
    client: server.client,
    read: () => nights,
    write: (next) => {
      nights = next;
    },
    today: TODAY,
    now: () => 7_000,
  };
  return { server, ports, nights: () => nights };
}

describe('“Just me”', () => {
  it('sends nothing at all, marked, changed and taken back', async () => {
    const { server, ports, nights } = phone();
    await keepToMyself(ports, { date: SATURDAY, kind: 'stag_or_hen' });
    await keepToMyself(ports, { date: SATURDAY, kind: 'wedding' });
    expect(nights()).toEqual([
      { date: SATURDAY, kind: 'wedding', told: 'you', groupId: null, at: 7_000 },
    ]);
    await takeBack(ports, SATURDAY);
    expect(nights()).toEqual([]);
    expect(server.calls()).toEqual([]);
  });

  it('gives a suggested week its date and nothing else', async () => {
    const { server, ports, nights } = phone();
    await keepToMyself(ports, { date: SATURDAY, kind: 'stag_or_hen' });
    await askProposal(server.client, MONDAY, avoidFor(MONDAY, nights())).catch(() => undefined);
    expect(server.calls()).toEqual(['POST /v1/week-plan/proposal']);
    expect(server.bodies()).toEqual([{ week: MONDAY, avoid: [SATURDAY] }]);
    expect(JSON.stringify(server.bodies())).not.toMatch(/stag|kind|night/i);
  });

  it('is in no query key, and no log line says anything of a night', () => {
    expect(keySegments().join(' ')).not.toMatch(/big-night|night/i);
    expect(loggedWith(/night|kind|avoid/i)).toEqual([]);
  });

  it('is never put in the query cache: no file that holds the nights writes there', () => {
    const writes = sourceFiles(path.join(SRC, 'big-nights')).filter((file) =>
      /setQueryData|useQuery\(|useMutation\(/.test(readFileSync(file, 'utf8')),
    );
    expect(writes).toEqual([]);
  });

  it('only change.ts makes a call about a night, so nothing else can send one', () => {
    const callers = sourceFiles(SRC)
      .filter((file) => /tellBigNight\(|takeBackBigNight\(/.test(readFileSync(file, 'utf8')))
      .map((file) => path.relative(SRC, file));
    expect([...callers].sort()).toEqual(['big-nights/api.ts', 'big-nights/change.ts']);
  });
});

describe('“Tell the group”', () => {
  it('sends the kind to the group named, then writes it down', async () => {
    const transport = fakeTransport(() => reply(204));
    const client = createApiClient({ server: SERVER, getToken: async () => 'token', transport });
    const { ports, nights } = phone();
    const aimed = { ...ports, client: scopedClient(client, { id: 'g-2', send: true }) };
    await tellGroup(aimed, { date: SATURDAY, kind: 'match' }, 'g-2');
    const [call] = transport.calls;
    expect(new URL(call!.url).pathname).toBe(`/v1/big-nights/${SATURDAY}`);
    expect(new URL(call!.url).searchParams.get('group')).toBe('g-2');
    expect(JSON.parse(String(call!.body))).toEqual({ kind: 'match' });
    expect(nights()[0]).toMatchObject({ told: 'group', groupId: 'g-2' });
  });

  it('puts back what was there before when the server refuses it, and only then', async () => {
    const mine: BigNight = { date: SATURDAY, kind: 'wedding', told: 'you', groupId: null, at: 1 };
    const { ports, nights } = phone(
      { [`PUT /v1/big-nights/${SATURDAY}`]: refused(409, 'day_closed') },
      [mine],
    );
    await expect(tellGroup(ports, { date: SATURDAY, kind: 'match' }, 'g-1')).rejects.toBeDefined();
    expect(nights()).toEqual([mine]);
  });

  it('writes nothing down when the server refuses it', async () => {
    const { ports, nights } = phone({
      [`PUT /v1/big-nights/${SATURDAY}`]: refused(403, 'more_consent_required'),
    });
    await expect(tellGroup(ports, { date: SATURDAY, kind: 'match' }, 'g-1')).rejects.toMatchObject({
      code: 'more_consent_required',
    });
    expect(nights()).toEqual([]);
  });

  const TOLD: BigNight = { date: SATURDAY, kind: 'match', told: 'group', groupId: 'g-1', at: 1 };

  it('kept to yourself after all: the telling is taken back first', async () => {
    const { server, ports, nights } = phone(
      { [`DELETE /v1/big-nights/${SATURDAY}`]: { status: 204 } },
      [TOLD],
    );
    await keepToMyself(ports, { date: SATURDAY, kind: 'match' });
    expect(server.calls()).toEqual([`DELETE /v1/big-nights/${SATURDAY}`]);
    expect(server.bodies()).toEqual([undefined]);
    expect(nights()[0]?.told).toBe('you');
  });

  it('stays told, on the phone too, when taking it back does not go through', async () => {
    const { ports, nights } = phone(
      { [`DELETE /v1/big-nights/${SATURDAY}`]: refused(500, 'internal') },
      [TOLD],
    );
    await expect(takeBack(ports, SATURDAY)).rejects.toBeDefined();
    await expect(keepToMyself(ports, { date: SATURDAY, kind: 'match' })).rejects.toBeDefined();
    expect(nights()).toEqual([TOLD]);
  });
});
