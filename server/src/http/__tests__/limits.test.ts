// The two limits' tables on their own: each forgets its least recent entry when full, so memory
// stays bounded, and a forgotten entry starts afresh.

import type { NextFunction, Request, Response } from 'express';
import { describe, expect, it } from 'vitest';

import { createLogger } from '../../logger.js';
import { addressLimit } from '../address-limit.js';
import { Failure } from '../failure.js';
import { personLimit } from '../person-limit.js';

const log = createLogger(() => undefined);
const next: NextFunction = () => undefined;
const resFor = (clerkUserId: string) => ({ locals: { clerkUserId } }) as unknown as Response;
const reqFrom = (address: string) => ({ headers: {}, socket: { remoteAddress: address } }) as unknown as Request;

function refused(run: () => void): boolean {
  try {
    run();
    return false;
  } catch (error) {
    if (error instanceof Failure && error.code === 'limit_reached') return true;
    throw error;
  }
}

describe('personLimit', () => {
  it('forgets the person heard from least recently when its table is full', () => {
    const limit = personLimit({ burst: 1, refillMs: 60_000, maxTracked: 2, now: () => 0, log });
    limit({} as Request, resFor('a'), next);
    limit({} as Request, resFor('b'), next);
    expect(refused(() => limit({} as Request, resFor('a'), next))).toBe(true);
    limit({} as Request, resFor('c'), next); // b is now the least recent, and goes
    expect(refused(() => limit({} as Request, resFor('b'), next))).toBe(false);
  });
});

describe('addressLimit', () => {
  it('forgets the address counted least recently when its table is full', () => {
    const limit = addressLimit({ perWindow: 1, windowMs: 60_000, maxTracked: 2, trustRealIp: false, now: () => 0, log });
    const res = { locals: {} } as unknown as Response;
    limit(reqFrom('192.0.2.1'), res, next);
    limit(reqFrom('192.0.2.2'), res, next);
    expect(refused(() => limit(reqFrom('192.0.2.1'), res, next))).toBe(true);
    limit(reqFrom('192.0.2.3'), res, next); // 192.0.2.1 was counted least recently (a refusal counts nothing), and goes
    expect(refused(() => limit(reqFrom('192.0.2.1'), res, next))).toBe(false);
    expect(refused(() => limit(reqFrom('192.0.2.3'), res, next))).toBe(true);
  });

  it('counts a socket with no address in one shared bucket', () => {
    const limit = addressLimit({ perWindow: 1, windowMs: 60_000, trustRealIp: true, now: () => 0, log });
    const res = { locals: {} } as unknown as Response;
    const noAddress = { headers: { 'x-real-ip': 'not an ip' }, socket: {} } as unknown as Request;
    limit(noAddress, res, next);
    expect(refused(() => limit(noAddress, res, next))).toBe(true);
  });
});
