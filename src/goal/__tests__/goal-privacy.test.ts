// How many drinks a usual week was, and what one costs, never leave the phone, with the goal on
// (PRD-004 US-410): the whole way from the usual week to the server, turned on and then kept in step,
// sends one whole figure and its money sign and nothing else; the one file that puts a figure in a
// request is api.ts; and no log line of the goal's holds a figure.

import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it, vi } from 'vitest';

import { logger } from '../../lib/logger';
import { sourceFiles, SRC } from '../../lib/__tests__/phone-only';
import { fakeServer } from '../../onboarding/__tests__/fake-server';
import { ALWAYS_LIVE } from '../../session/generation';
import { putGoalShare, type Figure } from '../api';
import { figureOf } from '../figure';
import { createSentMemory } from '../sent';
import { startAdding, updateAdded, type GoalPorts } from '../sync';
import { USUAL } from './fixtures';

const DRY = (seasonDays: number) => ({ doing: true, seasonDays });

function wired(status: number) {
  const server = fakeServer({ 'PUT /v1/me/goal-share': { status, body: { amount: 1 } } });
  const sent = createSentMemory(() => 1);
  const ports: GoalPorts = {
    put: (figure: Figure, start: boolean) => putGoalShare(server.client, figure, { start }),
    stop: async () => undefined,
    note: () => undefined,
    readAgain: () => undefined,
    last: () => sent.last('g-1'),
    keep: (figure) => sent.keep('g-1', figure),
    forget: () => sent.forget('g-1'),
    live: ALWAYS_LIVE,
  };
  return { server, ports };
}

describe('what adding to the goal sends', () => {
  it('is one whole figure and its sign: never the drinks a week, nor what one costs', async () => {
    const { server, ports } = wired(200);
    const first = figureOf(USUAL, DRY(10));
    if (first === null) throw new Error('a figure');
    await startAdding(ports, first);
    await updateAdded(ports, () => figureOf(USUAL, DRY(11)));
    const bodies = server.bodies() as Readonly<Record<string, unknown>>[];
    expect(bodies.map((body) => Object.keys(body).sort())).toEqual([
      ['amount', 'currency', 'start'],
      ['amount', 'currency'],
    ]);
    for (const body of bodies) {
      expect(Number.isInteger(body.amount)).toBe(true);
      expect(Object.values(body)).not.toContain(USUAL.perWeek);
      expect(JSON.stringify(body)).not.toContain(String(USUAL.cost));
    }
  });

  it('logs no figure when it fails', async () => {
    const warn = vi.spyOn(logger, 'warn').mockImplementation(() => undefined);
    const { ports } = wired(500);
    const figure = figureOf(USUAL, DRY(10));
    if (figure === null) throw new Error('a figure');
    await startAdding(ports, figure);
    await updateAdded(ports, () => figure);
    expect(warn).toHaveBeenCalledTimes(2);
    expect(JSON.stringify(warn.mock.calls)).not.toContain(String(figure.amount));
    warn.mockRestore();
  });

  it('only the goal’s api.ts sends it, and it knows nothing of a usual week', () => {
    const files = sourceFiles(join(SRC, 'goal'));
    const sending = files.filter((file) => /client\.request\(/.test(readFileSync(file, 'utf8')));
    expect(sending.map((file) => file.split('/').at(-1))).toEqual(['api.ts']);
    expect(readFileSync(join(SRC, 'goal/api.ts'), 'utf8')).not.toMatch(/perWeek|\bcost:|UsualWeek/);
  });
});
