// The erase command (`npm run erase`, src/erase-cli.ts): a delete request sent by email, answered
// without SQL (docs/release/delete-requests.md). Two commands, each about one Clerk user id:
//
//   status <clerk user id>        where the account's delete stands
//   start <clerk user id> --yes   sets the mark the app's "Delete all my data" sets (erasing_at)
//
// `start` deletes nothing itself: from the mark on, every route but DELETE /v1/me refuses the
// account, and the server's job (people/erase.ts finishErases) runs the same steps as DELETE
// /v1/me once the mark is ERASE_FINISH_AFTER_MS old. Starting one twice, or one already running or
// done, changes nothing and says so. Nothing printed holds a name or an email: the person's id
// (fourteen:…, the id the server's log lines carry) and times only. Pure over its ports.

import { clerkUserIdOf, type ClerkUserId } from '../clerk/types.js';
import { ERASE_FINISH_AFTER_MS } from './erase.js';
import type { Account, EraseStore } from './erase-store.js';

export type EraseCommandDeps = Readonly<{
  erasing: Pick<EraseStore, 'accountOf' | 'markByClerk'>;
  now: () => Date;
  out: (line: string) => void;
  err: (line: string) => void;
}>;

export const USAGE = 'usage: npm run erase -- status <clerk user id> | npm run erase -- start <clerk user id> --yes';

/** Exit codes: 0 done (or nothing to do, said), 1 no such account, 2 not understood. */
export const EXIT = Object.freeze({ ok: 0, noAccount: 1, usage: 2 });

const NO_ACCOUNT =
  'none: no person on the server has this Clerk user id. If the user exists in the Clerk dashboard, delete it there: nothing else holds it.';

const finishedFrom = (since: Date): string => new Date(since.getTime() + ERASE_FINISH_AFTER_MS).toISOString();
const yesNo = (done: boolean): string => (done ? 'yes' : 'no');

/** The one line `status` prints for an account. */
export function statusLine(account: Account): string {
  switch (account.kind) {
    case 'none':
      return NO_ACCOUNT;
    case 'erased':
      return `deleted: nothing of this account is left on the server; an old sign-in is refused until ${account.refusedUntil.toISOString()}.`;
    case 'kept':
      return `not deleting: person ${account.personId} has no delete begun.`;
    default:
      return [
        `deleting: person ${account.personId}, begun ${account.since.toISOString()};`,
        `Automatos done: ${yesNo(account.automatosErased)}; Clerk done: ${yesNo(account.clerkDeleted)};`,
        `the server's job finishes it from ${finishedFrom(account.since)}, then status says none.`,
      ].join(' ');
  }
}

async function status(deps: EraseCommandDeps, clerkUserId: ClerkUserId): Promise<number> {
  const account = await deps.erasing.accountOf(clerkUserId, deps.now());
  deps.out(`erase status: ${statusLine(account)}`);
  return account.kind === 'none' ? EXIT.noAccount : EXIT.ok;
}

async function start(deps: EraseCommandDeps, clerkUserId: ClerkUserId): Promise<number> {
  const at = deps.now();
  const marked = await deps.erasing.markByClerk(clerkUserId, at);
  if (marked !== null) {
    deps.out(
      `erase start: marked: person ${marked} is being deleted from ${at.toISOString()}; the server's job finishes it from ${finishedFrom(at)}. Check with: npm run erase -- status <clerk user id>`,
    );
    return EXIT.ok;
  }
  const account = await deps.erasing.accountOf(clerkUserId, at);
  if (account.kind === 'none') {
    deps.out(`erase start: nothing changed: ${NO_ACCOUNT}`);
    return EXIT.noAccount;
  }
  deps.out(`erase start: nothing changed: ${statusLine(account)}`);
  return EXIT.ok;
}

type Parsed = Readonly<{ command: 'status' | 'start'; clerkUserId: ClerkUserId }> | Readonly<{ problem: string }>;

/** The arguments: one command, one Clerk user id, and `--yes` with `start` (only there). */
export function parseArgs(argv: readonly string[]): Parsed {
  const [command, id, ...rest] = argv;
  const clerkUserId = clerkUserIdOf(id);
  if (command !== 'status' && command !== 'start') return { problem: USAGE };
  if (clerkUserId === null) return { problem: `a Clerk user id is letters, digits, _ and - (it starts user_). ${USAGE}` };
  const yes = rest.length === 1 && rest[0] === '--yes';
  if (command === 'status' && rest.length > 0) return { problem: USAGE };
  if (command === 'start' && !yes) {
    return { problem: 'erase start: nothing changed: add --yes once the account holder has confirmed from their address.' };
  }
  return { command, clerkUserId };
}

/** Runs the command: its exit code. */
export async function runEraseCommand(argv: readonly string[], deps: EraseCommandDeps): Promise<number> {
  const parsed = parseArgs(argv);
  if ('problem' in parsed) {
    deps.err(parsed.problem);
    return EXIT.usage;
  }
  return parsed.command === 'status' ? status(deps, parsed.clerkUserId) : start(deps, parsed.clerkUserId);
}
