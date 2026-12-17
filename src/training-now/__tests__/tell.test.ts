// A start told to the group (PRD-004 US-413): one call with nothing in it, only when some group's
// switch is on and it shares check-ins there; what the phone holds is used first; a failure is
// logged and never reaches the workout; and only a start tells, never coming back to one.

import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it, vi } from 'vitest';

import { fakeServer, refused } from '../../onboarding/__tests__/fake-server';
import { ALWAYS_LIVE } from '../../session/generation';
import type { Sharing } from '../../sharing/schemas';
import { tellOfStart, tellsOnStart, tellTrainingNow, type TellPorts } from '../tell';

const OFF: Sharing = { checkIns: true, dryDays: true, tellOnCheckIn: true, tellOnStart: false };
const ON: Sharing = { ...OFF, tellOnStart: true };

function ports(
  groups: Readonly<Record<string, Readonly<{ held?: Sharing; server?: Sharing }>>>,
  over: Partial<TellPorts> = {},
) {
  const tell = vi.fn(async () => undefined);
  const failed = vi.fn();
  const read = vi.fn(async (id: string) => {
    const found = groups[id]?.server;
    if (found === undefined) throw new Error('offline');
    return found;
  });
  const all: TellPorts = {
    groupIds: Object.keys(groups),
    held: (id) => groups[id]?.held,
    read,
    tell,
    live: ALWAYS_LIVE,
    failed,
    ...over,
  };
  return { all, tell, failed, read };
}

describe('whether a group is told', () => {
  it('needs the switch on, check-ins shared, and the person not stepped back', () => {
    expect(tellsOnStart(ON)).toBe(true);
    expect(tellsOnStart(OFF)).toBe(false);
    expect(tellsOnStart({ ...ON, checkIns: false })).toBe(false);
    expect(tellsOnStart({ ...ON, steppedBack: true })).toBe(false);
    expect(tellsOnStart({ checkIns: true, dryDays: true, tellOnCheckIn: true })).toBe(false);
    expect(tellsOnStart(undefined)).toBe(false);
  });
});

describe('one start', () => {
  it('sends one call for two groups with it on, and reads nothing the phone holds', async () => {
    const { all, tell, read } = ports({ a: { held: ON }, b: { held: ON } });
    await tellOfStart(all);
    expect(tell).toHaveBeenCalledTimes(1);
    expect(read).not.toHaveBeenCalled();
  });

  it('sends nothing with it off in every group, or in no group', async () => {
    const off = ports({ a: { held: OFF, server: OFF }, b: { server: OFF } });
    await tellOfStart(off.all);
    expect(off.tell).not.toHaveBeenCalled();
    const alone = ports({});
    await tellOfStart(alone.all);
    expect(alone.tell).not.toHaveBeenCalled();
  });

  it('asks for a group the phone has not read, and goes on past one it cannot', async () => {
    const { all, tell, failed } = ports({ a: {}, b: { server: ON } });
    await tellOfStart(all);
    expect(tell).toHaveBeenCalledTimes(1);
    expect(failed).toHaveBeenCalledTimes(1);
  });

  it('never rejects, and sends nothing once the person has left', async () => {
    const down = async () => {
      throw new Error('offline');
    };
    const failing = ports({ a: { held: ON } }, { tell: down });
    await expect(tellOfStart(failing.all)).resolves.toBeUndefined();
    expect(failing.failed).toHaveBeenCalledTimes(1);
    const left = ports({ a: { held: ON } }, { live: () => false });
    await tellOfStart(left.all);
    expect(left.tell).not.toHaveBeenCalled();
  });

  it('carries nothing: no body, no group', async () => {
    const server = fakeServer({ 'POST /v1/training-now': { status: 204 } });
    await tellTrainingNow(server.client);
    expect(server.calls()).toEqual(['POST /v1/training-now']);
    expect(server.bodies()).toEqual([undefined]);
    const down = fakeServer({ 'POST /v1/training-now': refused(503, 'unavailable') });
    await expect(tellTrainingNow(down.client)).rejects.toThrow();
  });
});

describe('where it is told from', () => {
  const source = (file: string) => readFileSync(join(__dirname, '..', '..', file), 'utf8');
  const start = source('workouts/StartWorkout.tsx');

  it('is the start alone, once the player is open, and not awaited', () => {
    expect(start.match(/tellGroup\(\)/g)).toHaveLength(1);
    const go = start.slice(start.indexOf('const go ='), start.indexOf('const carryOn ='));
    expect(go.indexOf('router.push(routes.workoutPlayer)')).toBeLessThan(go.indexOf('tellGroup()'));
    expect(go).not.toContain('await');
  });

  it('is nowhere in the player or "Carry on"', () => {
    for (const file of ['PlayerScreen.tsx', 'PlayerStep.tsx', 'CarryOnCard.tsx', 'use-player.ts']) {
      expect(source(`workouts/${file}`)).not.toContain('training-now');
    }
  });

  it('asks nothing of a server without the week ahead', () => {
    expect(source('training-now/use-tell.ts')).toContain('!moreOffered(consent)) return;');
  });
});
