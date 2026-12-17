// Adding to the goal over fake ports: on by the person's own tap alone, off only once the server has
// it, updates quiet and never with `start`, each refusal's end, one request at a time so an older
// figure never lands last, and nothing kept once the person has left.

import { describe, expect, it, vi } from 'vitest';

import { ApiError } from '../../api/errors';
import { ALWAYS_LIVE, type Live } from '../../session/generation';
import type { Figure } from '../api';
import { createSentMemory, sameFigure } from '../sent';
import { startAdding, stopAdding, updateAdded, type GoalPorts } from '../sync';
import { createTurns } from '../turns';

const FIGURE: Figure = { amount: 54, currency: '€' };
const refusal = (status: number, code: string) =>
  new ApiError(status === 403 ? 'forbidden' : 'conflict', { status, code });

function fakePorts(failing: unknown = null, live: Live = ALWAYS_LIVE, last: Figure | null = null) {
  const answer = async () => {
    if (failing !== null) throw failing;
  };
  return {
    put: vi.fn(answer),
    stop: vi.fn(answer),
    note: vi.fn(),
    readAgain: vi.fn(),
    last: () => last,
    keep: vi.fn(),
    forget: vi.fn(),
    live,
  } satisfies GoalPorts;
}

describe('turning it on', () => {
  it('sends the figure with `start`, then shows on and reads the total again', async () => {
    const ports = fakePorts();
    expect(await startAdding(ports, FIGURE)).toEqual({ kind: 'on' });
    expect(ports.put).toHaveBeenCalledWith(FIGURE, true);
    expect(ports.note).toHaveBeenCalledWith(true);
    expect(ports.keep).toHaveBeenCalledWith(FIGURE);
    expect(ports.readAgain).toHaveBeenCalled();
  });

  it('asks for the wording, says another money sign, and leaves it off on any failure', async () => {
    const consent = fakePorts(refusal(403, 'more_consent_required'));
    expect((await startAdding(consent, FIGURE)).kind).toBe('consent');
    const sign = fakePorts(refusal(409, 'currency_differs'));
    expect((await startAdding(sign, FIGURE)).kind).toBe('currency');
    expect(sign.readAgain).toHaveBeenCalled();
    const offline = fakePorts(new ApiError('network'));
    expect((await startAdding(offline, FIGURE)).kind).toBe('failed');
    for (const ports of [consent, sign, offline]) expect(ports.note).not.toHaveBeenCalled();
  });
});

describe('turning it off', () => {
  it('shows off only once the server has taken the figure away', async () => {
    const ports = fakePorts();
    expect(await stopAdding(ports)).toBe('stopped');
    expect(ports.note).toHaveBeenCalledWith(false);
    expect(ports.forget).toHaveBeenCalled();
    const failed = fakePorts(new ApiError('network'));
    expect(await stopAdding(failed)).toBe('failed');
    expect(failed.note).not.toHaveBeenCalled();
  });
});

describe('keeping it in step', () => {
  it('sends a changed figure without `start`, and the same one never twice', async () => {
    const ports = fakePorts(null, ALWAYS_LIVE, { amount: 47, currency: '€' });
    expect(await updateAdded(ports, () => FIGURE)).toBe('sent');
    expect(ports.put).toHaveBeenCalledWith(FIGURE, false);
    const same = fakePorts(null, ALWAYS_LIVE, FIGURE);
    expect(await updateAdded(same, () => ({ ...FIGURE }))).toBe('none');
    expect(same.put).not.toHaveBeenCalled();
    expect(await updateAdded(fakePorts(), () => null)).toBe('none');
  });

  it('with no signal it is tried again, and nothing here changes', async () => {
    const ports = fakePorts(new ApiError('network'));
    expect(await updateAdded(ports, () => FIGURE)).toBe('retry');
    expect(ports.keep).not.toHaveBeenCalled();
    expect(ports.note).not.toHaveBeenCalled();
  });

  it('a figure that is off, or a goal gone, turns the switch off here; nothing turns it on', async () => {
    for (const code of ['not_sharing', 'no_goal']) {
      const ports = fakePorts(refusal(409, code));
      expect(await updateAdded(ports, () => FIGURE)).toBe('settled');
      expect(ports.note.mock.calls).toEqual([[false]]);
      expect(ports.readAgain).toHaveBeenCalled();
    }
  });

  it('another money sign, a wording not agreed or a group left is let be', async () => {
    const sign = fakePorts(refusal(409, 'currency_differs'));
    expect(await updateAdded(sign, () => FIGURE)).toBe('settled');
    expect(sign.readAgain).toHaveBeenCalled();
    const consent = fakePorts(refusal(403, 'more_consent_required'));
    expect(await updateAdded(consent, () => FIGURE)).toBe('settled');
    for (const ports of [sign, consent]) expect(ports.note).not.toHaveBeenCalled();
  });

  it('sends nothing, and keeps nothing, once the person has left', async () => {
    const gone = fakePorts(null, () => false);
    expect(await updateAdded(gone, () => FIGURE)).toBe('none');
    expect(gone.put).not.toHaveBeenCalled();
    await startAdding(gone, FIGURE);
    await stopAdding(gone);
    for (const port of [gone.keep, gone.note, gone.forget, gone.readAgain]) {
      expect(port).not.toHaveBeenCalled();
    }
  });
});

describe('one request at a time for a group', () => {
  it('the next waits for the one before, and reads the newest figure', async () => {
    const inTurn = createTurns();
    const order: string[] = [];
    let finish: () => void = () => undefined;
    let newest = 47;
    const first = inTurn('g-1', async () => {
      await new Promise<void>((resolve) => (finish = resolve));
      order.push('first');
    });
    const second = inTurn('g-1', async () => void order.push(`second ${newest}`));
    const other = inTurn('g-2', async () => void order.push('another group'));
    await other;
    newest = 54;
    finish();
    await Promise.all([first, second]);
    expect(order).toEqual(['another group', 'first', 'second 54']);
  });

  it('a failure ends only its own turn', async () => {
    const inTurn = createTurns();
    const failed = inTurn('g-1', () => Promise.reject(new Error('no')));
    const next = inTurn('g-1', async () => 'done');
    await expect(failed).rejects.toThrow('no');
    expect(await next).toBe('done');
  });
});

describe('what was last sent', () => {
  it('is kept for its session and its group, and goes when the group is left', () => {
    let session = 1;
    const sent = createSentMemory(() => session);
    sent.keep('g-1', FIGURE);
    sent.keep('g-2', { ...FIGURE, amount: 9 });
    expect(sent.last('g-1')).toEqual(FIGURE);
    sent.forget('g-1');
    expect(sent.last('g-1')).toBeNull();
    expect(sent.last('g-2')?.amount).toBe(9);
    session = 2;
    expect(sent.last('g-2')).toBeNull();
  });

  it('is the same only in the same money', () => {
    expect(sameFigure(FIGURE, { ...FIGURE })).toBe(true);
    expect(sameFigure(FIGURE, { ...FIGURE, currency: '£' })).toBe(false);
    expect(sameFigure(FIGURE, null)).toBe(false);
  });
});
