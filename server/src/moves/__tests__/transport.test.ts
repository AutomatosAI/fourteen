// The one GET: bounded, never redirected, and only to a public address. A fake request stands in for
// node:https: nothing is opened.

import type { LookupAddress } from 'node:dns';
import { EventEmitter } from 'node:events';
import { Readable } from 'node:stream';

import { describe, expect, it } from 'vitest';

import { isPublicAddress, PrivateAddressError, publicLookup } from '../addresses.js';
import { createGet, USER_AGENT, WgerError, type SendRequest, type SentRequest } from '../transport.js';

const ASK = { accept: 'application/json', maxBytes: 10 };
const ADDRESS = new URL('https://wger.example.test/api/v2/license/');

type RequestOptions = Parameters<SendRequest>[1];
type Answer = Readonly<{ status?: number; headers?: Record<string, string>; pieces?: readonly string[] }>;

/** A request that answers `answer`, or fails, or never answers until its signal aborts. */
function sending(answer: Answer | Error | 'never', seen: { url?: URL; options?: RequestOptions } = {}) {
  return (url: URL, options: RequestOptions): SentRequest => {
    Object.assign(seen, { url, options });
    const request = new EventEmitter();
    options.signal?.addEventListener('abort', () => request.emit('error', new Error('aborted')));
    const end = (): void => {
      if (answer === 'never') return;
      if (answer instanceof Error) return void queueMicrotask(() => request.emit('error', answer));
      const response = Readable.from((answer.pieces ?? ['{}']).map((piece) => Buffer.from(piece)));
      queueMicrotask(() => request.emit('response', Object.assign(response, { statusCode: answer.status ?? 200, headers: answer.headers ?? {} })));
    };
    return Object.assign(request, { end });
  };
}

const failure = async (run: Promise<unknown>): Promise<WgerError> => {
  const error = await run.then(() => null, (thrown: unknown) => thrown);
  expect(error).toBeInstanceOf(WgerError);
  return error as WgerError;
};

describe('createGet', () => {
  it('gives a 200 whole, and sends only what it must', async () => {
    const seen: { url?: URL; options?: RequestOptions } = {};
    const get = createGet({ send: sending({ headers: { 'content-type': 'application/json' }, pieces: ['{"a"', ':1}'] }, seen) });
    expect(await get(ADDRESS, ASK)).toEqual({ type: 'application/json', bytes: Buffer.from('{"a":1}') });
    expect(seen.options?.headers).toEqual({ Accept: 'application/json', 'Accept-Encoding': 'identity', 'User-Agent': USER_AGENT });
    expect(seen.options?.lookup).toBeTypeOf('function');
    expect(USER_AGENT).not.toMatch(/@/);
  });

  it('follows no redirect, to another host or the same', async () => {
    for (const status of [301, 302, 307, 308]) {
      const error = await failure(createGet({ send: sending({ status, headers: { location: 'https://other.test/' } }) })(ADDRESS, ASK));
      expect([error.kind, error.status]).toEqual(['refused', status]);
    }
  });

  it('refuses any status but 200', async () => {
    for (const status of [204, 206, 403, 404, 429, 500]) expect((await failure(createGet({ send: sending({ status }) })(ADDRESS, ASK))).status).toBe(status);
  });

  it('stops at the size it was given, whatever the header says', async () => {
    expect((await failure(createGet({ send: sending({ pieces: ['12345', '678901'] }) })(ADDRESS, ASK))).kind).toBe('too_large');
    expect((await failure(createGet({ send: sending({ headers: { 'content-length': '11' } }) })(ADDRESS, ASK))).kind).toBe('too_large');
  });

  it('refuses a packed answer it did not ask for', async () => {
    expect((await failure(createGet({ send: sending({ headers: { 'content-encoding': 'gzip' } }) })(ADDRESS, ASK))).kind).toBe('unreadable');
  });

  it('gives up in time, and says a failed connection is the network', async () => {
    expect((await failure(createGet({ send: sending('never'), timeoutMs: 5 })(ADDRESS, ASK))).kind).toBe('timeout');
    const error = await failure(createGet({ send: sending(new Error('connect ECONNREFUSED 10.1.2.3')) })(ADDRESS, ASK));
    expect([error.kind, error.message]).toEqual(['network', 'wger: network.']);
    expect((await failure(createGet({ send: sending(new PrivateAddressError()) })(ADDRESS, ASK))).kind).toBe('private_address');
  });

  it('holds the address it connects to, as its name is looked up then, to a public one', async () => {
    const asked: string[] = [];
    /** Looks the name up as node:https does, and answers only when the lookup lets it. */
    const connecting = (url: URL, options: RequestOptions): SentRequest => {
      const request = sending({ pieces: ['{}'] })(url, options) as unknown as EventEmitter & { end: () => void };
      const answer = request.end.bind(request);
      const end = (): void => options.lookup?.(url.hostname, {}, (error) => (error === null ? answer() : void request.emit('error', error)));
      return Object.assign(request, { end });
    };
    const going = (address: string) =>
      createGet({
        send: connecting,
        resolve: (hostname, _options, callback) => {
          asked.push(hostname);
          callback(null, [{ address, family: 4 }]);
        },
      })(new URL('https://wger.example.test//other.test/a.png'), ASK);
    expect((await going('8.8.8.8')).bytes.toString()).toBe('{}');
    for (const address of ['127.0.0.1', '10.0.0.5', '169.254.169.254']) expect((await failure(going(address))).kind).toBe('private_address');
    expect(new Set(asked)).toEqual(new Set(['wger.example.test']));
  });

  it('never sends to http or to a number for a host', async () => {
    const send = (): SentRequest => {
      throw new Error('sent');
    };
    for (const address of ['http://wger.example.test/', 'https://127.0.0.1/', 'https://8.8.8.8/', 'https://[::1]/', 'https://2130706433/']) {
      expect((await failure(createGet({ send })(new URL(address), ASK))).kind).toBe('private_address');
    }
  });
});

describe('isPublicAddress', () => {
  it.each(['8.8.8.8', '1.1.1.1', '172.15.0.1', '172.32.0.1', '100.63.255.255', '2606:4700:4700::1111', '2a01:4f8::1'])('%s is public', (address) => {
    expect(isPublicAddress(address)).toBe(true);
  });

  it.each([
    '0.0.0.0', '10.0.0.1', '100.64.0.1', '127.0.0.1', '169.254.169.254', '172.16.0.1', '172.31.255.255', '192.168.1.1', '198.18.0.1', '224.0.0.1',
    '255.255.255.255', '::', '::1', '::ffff:10.0.0.1', '::ffff:8.8.8.8', 'fc00::1', 'fd12::1', 'fe80::1', 'ff02::1', '64:ff9b::a00:1', '2001:db8::1',
    '2001::1', '2002:a00:1::', 'wger.example.test', '',
  ])('%s is not', (address) => {
    expect(isPublicAddress(address)).toBe(false);
  });
});

describe('publicLookup', () => {
  const finding = (...addresses: readonly string[]) =>
    publicLookup((_name, _options, callback) => callback(null, addresses.map((address): LookupAddress => ({ address, family: address.includes(':') ? 6 : 4 }))));
  const lookedUp = (lookup: ReturnType<typeof publicLookup>, all: boolean): Promise<unknown> =>
    new Promise((resolve, reject) => lookup('wger.example.test', { all }, (error, found) => (error === null ? resolve(found) : reject(error))));

  it('gives the addresses when every one is public, in the form it was asked for', async () => {
    expect(await lookedUp(finding('8.8.8.8', '2606:4700::1'), true)).toEqual([{ address: '8.8.8.8', family: 4 }, { address: '2606:4700::1', family: 6 }]);
    expect(await lookedUp(finding('8.8.8.8'), false)).toBe('8.8.8.8');
  });

  it('refuses a name with one private address among others, or none at all', async () => {
    await expect(lookedUp(finding('8.8.8.8', '10.0.0.1'), true)).rejects.toBeInstanceOf(PrivateAddressError);
    await expect(lookedUp(finding(), false)).rejects.toBeInstanceOf(PrivateAddressError);
  });
});
