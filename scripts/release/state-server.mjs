// The state check's lines for Fourteen's own server and for Google Play (state.mjs). Read-only.
//
//   server-commit     the commit the server says it runs (GET /healthz's `commit`, which the host
//                     sets) is main's head (git ls-remote origin refs/heads/main)
//   play-*            Google Play: "not checked" until there is a Play account to ask
//
// The server's address is --server, else EXPO_PUBLIC_SERVER_URL; https only. Without one, or when
// the server or git cannot be asked, or the server names no commit, the line says "not checked"
// and why, and never passes. It never prints the server's answer, only the two short commits.

import { execFile } from 'node:child_process';
import process from 'node:process';

import { httpsTransport } from './asc.mjs';
import { APP_ROOT } from './project.mjs';
import { line } from './state-eas.mjs';

export const SERVER_CHECK = 'server-commit';
export const PLAY_CHECKS = Object.freeze([
  'play-app',
  'play-internal',
  'play-closed',
  'play-production',
]);
export const NO_PLAY =
  'there is no Google Play account to ask yet (docs/release/android.md, "(c) Google Play internal testing")';
export const HEALTHZ_TIMEOUT_MS = 10_000;
export const GIT_TIMEOUT_MS = 30_000;

const COMMIT = /^[0-9a-f]{40}$/;
const short = (commit) => commit.slice(0, 7);
const messageOf = (error) => (error instanceof Error ? error.message : String(error));
const notChecked = (why) => line(SERVER_CHECK, 'not checked', why);

/** The Google Play lines: not checked, each, while there is no Play account. */
export function playLines() {
  return PLAY_CHECKS.map((check) => line(check, 'not checked', NO_PLAY));
}

/** The server's https origin, or null; `why` says what is wrong with a given one. */
export function serverAddress(given) {
  if (given === undefined || given.trim() === '') return { address: null, why: 'none given' };
  let url;
  try {
    url = new URL(given);
  } catch {
    return { address: null, why: 'it is not an address' };
  }
  if (url.protocol !== 'https:') return { address: null, why: 'it is not https' };
  return { address: url.origin, why: '' };
}

/** main's head on the remote, by `git ls-remote`. `run` is for tests. */
export function gitMainHead(run = execFile) {
  return new Promise((resolve, reject) => {
    run(
      'git',
      ['ls-remote', 'origin', 'refs/heads/main'],
      { cwd: APP_ROOT, timeout: GIT_TIMEOUT_MS, env: { ...process.env, GIT_TERMINAL_PROMPT: '0' } },
      (error, stdout) => {
        if (error) {
          reject(new Error('git ls-remote origin refs/heads/main failed'));
          return;
        }
        const head = String(stdout).split(/\s/)[0] ?? '';
        if (COMMIT.test(head)) resolve(head);
        else reject(new Error('git ls-remote named no commit for main'));
      },
    );
  });
}

/** GET /healthz over node:https (asc.mjs's transport: a redirect is never followed). */
export const healthzGet = (url) =>
  httpsTransport(
    { method: 'GET', url, headers: { accept: 'application/json' } },
    { timeoutMs: HEALTHZ_TIMEOUT_MS },
  );

/** What /healthz says the server runs: { commit } (null when it names none) or { why }. */
async function runningCommit(address, get) {
  let answer;
  try {
    answer = await get(`${address}/healthz`);
  } catch {
    return {
      why: `the server could not be asked GET /healthz (unreachable, or no answer within ${HEALTHZ_TIMEOUT_MS / 1000} s)`,
    };
  }
  if (answer.status !== 200)
    return { why: `the server answered GET /healthz with HTTP ${answer.status}` };
  let body;
  try {
    body = JSON.parse(answer.text);
  } catch {
    return { why: 'the server answered GET /healthz with something that is not JSON' };
  }
  const commit = body?.commit;
  if (typeof commit === 'string' && COMMIT.test(commit)) return { commit };
  return { commit: null };
}

function compared(running, head) {
  if (running === head)
    return line(SERVER_CHECK, 'ok', `the server runs main's head ${short(head)}`);
  return line(
    SERVER_CHECK,
    'FAIL',
    `the server runs ${short(running)}, main's head is ${short(head)}: the host has not deployed main (read its deploys)`,
  );
}

/**
 * The server-commit line. `get` and `git` are for tests.
 * @param {{ server?: string, env: Record<string, string | undefined>, get?: (url: string) => Promise<{ status: number, text: string }>, git?: () => Promise<string> }} options
 */
export async function serverLine({ server, env, get = healthzGet, git = gitMainHead }) {
  const { address, why } = serverAddress(server ?? env.EXPO_PUBLIC_SERVER_URL);
  if (address === null) {
    return notChecked(
      `no server address (${why}): pass --server https://<server>, or set EXPO_PUBLIC_SERVER_URL`,
    );
  }
  const running = await runningCommit(address, get);
  if (running.why) return notChecked(running.why);
  if (running.commit === null) {
    return notChecked(
      "the server names no commit: RAILWAY_GIT_COMMIT_SHA is not set on the host, or the server is older than /healthz's commit",
    );
  }
  try {
    return compared(running.commit, await git());
  } catch (error) {
    return notChecked(messageOf(error));
  }
}
