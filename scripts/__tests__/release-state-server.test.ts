// The state check's server and Google Play lines (scripts/release/state-server.mjs, docs/release/
// README.md "State check"), over a fake /healthz and a fake git: nothing here asks a server or a
// remote. The server line passes only when the commit the server says it runs is main's head.

import { afterAll, describe, expect, it } from 'vitest';

import { parseArgs } from '../release/state.mjs';
import {
  NO_PLAY,
  PLAY_CHECKS,
  gitMainHead,
  playLines,
  serverAddress,
  serverLine,
} from '../release/state-server.mjs';
import { scratchFolder } from './release-fixtures';
import { GOOD_ASC, GOOD_EAS, LINE, stateRunner } from './release-state-harness';

const scratch = scratchFolder('release-state-server-');
afterAll(scratch.cleanup);
const state = stateRunner(scratch.dir);

const MAIN = '0123456789abcdef0123456789abcdef01234567';
const OLD = 'fedcba9876543210fedcba9876543210fedcba98';
const SERVER = 'https://server.example.test';

type Get = (url: string) => Promise<{ status: number; text: string }>;

function healthz(status: number, body: unknown) {
  const asked: string[] = [];
  const get: Get = (url) => {
    asked.push(url);
    return Promise.resolve({ status, text: JSON.stringify(body) });
  };
  return { get, asked };
}

const mainIs = (head: string) => () => Promise.resolve(head);

describe('server-commit', () => {
  it("is ok when the server runs main's head, and asks /healthz only", async () => {
    const fake = healthz(200, { status: 'ok', commit: MAIN });
    const result = await serverLine({ server: SERVER, env: {}, get: fake.get, git: mainIs(MAIN) });
    expect(result).toBe("server-commit: ok: the server runs main's head 0123456");
    expect(fake.asked).toEqual([`${SERVER}/healthz`]);
    expect(result).toMatch(LINE);
  });

  it('fails when the host runs another commit, naming both, and the whole check exits 1', async () => {
    const fake = healthz(200, { status: 'ok', commit: OLD });
    const result = await state(GOOD_ASC, GOOD_EAS, {
      argv: ['--server', SERVER],
      serverGet: fake.get,
      git: mainIs(MAIN),
    });
    expect(result.lineOf('server-commit')).toBe(
      "server-commit: FAIL: the server runs fedcba9, main's head is 0123456: the host has not deployed main (read its deploys)",
    );
    expect(result.code).toBe(1);
  });

  it('reads the address from EXPO_PUBLIC_SERVER_URL when --server is not given', async () => {
    const fake = healthz(200, { status: 'ok', commit: MAIN });
    const env = { EXPO_PUBLIC_SERVER_URL: `${SERVER}/` };
    expect(await serverLine({ env, get: fake.get, git: mainIs(MAIN) })).toContain(': ok: ');
    expect(fake.asked).toEqual([`${SERVER}/healthz`]);
  });

  it.each([
    ['no address', undefined, 'no server address (none given)'],
    ['an http address', 'http://server.example.test', 'no server address (it is not https)'],
    ['not an address', 'server', 'no server address (it is not an address)'],
  ])('says not checked, and asks nothing, with %s', async (_, server, why) => {
    const fake = healthz(200, { status: 'ok', commit: MAIN });
    let gitAsked = false;
    const git = () => {
      gitAsked = true;
      return Promise.resolve(MAIN);
    };
    const result = await serverLine({ server, env: {}, get: fake.get, git });
    expect(result).toContain(`server-commit: not checked: ${why}`);
    expect(fake.asked).toEqual([]);
    expect(gitAsked).toBe(false);
  });

  it.each([
    [
      'names no commit',
      healthz(200, { status: 'ok', commit: null }).get,
      'the server names no commit',
    ],
    [
      'names something else',
      healthz(200, { status: 'ok', commit: 'main' }).get,
      'the server names no commit',
    ],
    ['is not ready', healthz(503, {}).get, 'answered GET /healthz with HTTP 503'],
    ['redirects (never followed)', healthz(301, {}).get, 'answered GET /healthz with HTTP 301'],
    [
      'answers what is not JSON',
      (() => Promise.resolve({ status: 200, text: '<html>' })) as Get,
      'something that is not JSON',
    ],
    [
      'cannot be reached',
      (() => Promise.reject(new Error('getaddrinfo ENOTFOUND'))) as Get,
      'could not be asked GET /healthz (unreachable, or no answer within 10 s)',
    ],
  ])('says not checked, never ok, when the server %s', async (_, get, why) => {
    const result = await serverLine({ server: SERVER, env: {}, get, git: mainIs(MAIN) });
    expect(result).toMatch(/^server-commit: not checked: /);
    expect(result).toContain(why);
  });

  it('says not checked when git cannot name main', async () => {
    const fake = healthz(200, { status: 'ok', commit: MAIN });
    const git = () => Promise.reject(new Error('git ls-remote origin refs/heads/main failed'));
    expect(await serverLine({ server: SERVER, env: {}, get: fake.get, git })).toBe(
      'server-commit: not checked: git ls-remote origin refs/heads/main failed',
    );
  });

  it("asks git for the remote's main, and takes only a whole commit", async () => {
    const calls: string[][] = [];
    const answering = (stdout: string, error: Error | null = null) =>
      ((
        command: string,
        args: string[],
        _options: unknown,
        done: (e: Error | null, out: string) => void,
      ) => {
        calls.push([command, ...args]);
        done(error, stdout);
      }) as unknown as Parameters<typeof gitMainHead>[0];
    await expect(gitMainHead(answering(`${MAIN}\trefs/heads/main\n`))).resolves.toBe(MAIN);
    expect(calls[0]).toEqual(['git', 'ls-remote', 'origin', 'refs/heads/main']);
    await expect(gitMainHead(answering(''))).rejects.toThrow('named no commit');
    await expect(gitMainHead(answering('', new Error('fatal')))).rejects.toThrow(
      'git ls-remote origin refs/heads/main failed',
    );
  });

  it('takes --server as an option, and its address as an origin', () => {
    expect(parseArgs(['--server', SERVER])).toMatchObject({ server: SERVER });
    expect(() => parseArgs(['--server'])).toThrow('--server needs a value');
    expect(serverAddress(`${SERVER}/healthz`).address).toBe(SERVER);
  });
});

describe('Google Play', () => {
  it('says not checked on every line while there is no Play account', () => {
    expect(playLines()).toEqual(PLAY_CHECKS.map((check) => `${check}: not checked: ${NO_PLAY}`));
    playLines().forEach((each) => expect(each).toMatch(LINE));
  });
});
