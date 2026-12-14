// The refusal limit's table on its own: bounded, forgetting the address refused least recently,
// and counting only once an answer of 401 has finished.

import { EventEmitter } from 'node:events';

import type { NextFunction, Request, Response } from 'express';
import { describe, expect, it } from 'vitest';

import { createLogger } from '../../logger.js';
import { Failure } from '../failure.js';
import { refusalLimit } from '../refusal-limit.js';
import { windowsOf } from '../../windows.js';

const log = createLogger(() => undefined);
const next: NextFunction = () => undefined;
const reqFrom = (address: string) => ({ headers: {}, socket: { remoteAddress: address } }) as unknown as Request;

/** A response that finishes with `status` when told to. */
function answer(status: number): Response & { finish: () => void } {
  const res = Object.assign(new EventEmitter(), { locals: {}, statusCode: status });
  return Object.assign(res, { finish: () => res.emit('finish') }) as unknown as Response & { finish: () => void };
}

async function heldBack(limit: ReturnType<typeof refusalLimit>, address: string): Promise<boolean> {
  try {
    await limit(reqFrom(address), answer(401), next);
    return false;
  } catch (error) {
    if (error instanceof Failure && error.code === 'limit_reached') return true;
    throw error;
  }
}

async function refuse(limit: ReturnType<typeof refusalLimit>, address: string, status = 401): Promise<void> {
  const res = answer(status);
  await limit(reqFrom(address), res, next);
  res.finish();
}

const limitOf = (maxTracked?: number) =>
  refusalLimit({
    perWindow: 1,
    windowMs: 60_000,
    trustRealIp: false,
    now: () => 0,
    log,
    tokenVerifies: () => Promise.resolve(false),
    ...(maxTracked === undefined ? {} : { maxTracked }),
  });

describe('refusalLimit', () => {
  it('counts a 401 only once its answer has finished, and nothing else', async () => {
    const limit = limitOf();
    await limit(reqFrom('192.0.2.1'), answer(401), next); // not finished yet
    expect(await heldBack(limit, '192.0.2.1')).toBe(false);
    await refuse(limit, '192.0.2.2', 404);
    await refuse(limit, '192.0.2.2', 200);
    expect(await heldBack(limit, '192.0.2.2')).toBe(false);
    await refuse(limit, '192.0.2.3');
    expect(await heldBack(limit, '192.0.2.3')).toBe(true);
  });

  it('keeps at most maxTracked addresses, forgetting the one refused least recently', async () => {
    const limit = limitOf(2);
    await refuse(limit, '192.0.2.1');
    await refuse(limit, '192.0.2.2');
    await refuse(limit, '192.0.2.3'); // 192.0.2.1 goes
    expect(await heldBack(limit, '192.0.2.1')).toBe(false);
    expect(await heldBack(limit, '192.0.2.3')).toBe(true);
  });

  it('defaults to 10,000 addresses', async () => {
    const limit = limitOf();
    for (let i = 0; i < 10_001; i += 1) await refuse(limit, `10.${(i >> 16) & 255}.${(i >> 8) & 255}.${i & 255}`);
    expect(await heldBack(limit, '10.0.0.0')).toBe(false); // the first, forgotten
    expect(await heldBack(limit, '10.0.39.16')).toBe(true); // the last (10,000), kept
  });
});

describe('windowsOf', () => {
  it('answers a wait of at least a second, and a full new window for a bucket it has not seen', () => {
    const windows = windowsOf({ perWindow: 1, windowMs: 60_000, maxTracked: 10 });
    expect(windows.waitSeconds('unseen', 0)).toBe(60);
    windows.record('a', 0);
    expect(windows.waitSeconds('a', 59_999)).toBe(1);
  });

  it('takes back a count only from the window it was counted in', () => {
    const windows = windowsOf({ perWindow: 1, windowMs: 60_000, maxTracked: 10 });
    windows.record('a', 0);
    windows.refund('a', 0);
    expect(windows.full('a', 1)).toBe(false);
    windows.refund('a', 0);
    windows.record('a', 1);
    expect(windows.full('a', 1)).toBe(true);
    windows.record('a', 60_001);
    windows.refund('a', 1);
    expect(windows.full('a', 60_002)).toBe(true);
    windows.refund('unseen', 0);
    expect(windows.full('unseen', 0)).toBe(false);
  });
});
