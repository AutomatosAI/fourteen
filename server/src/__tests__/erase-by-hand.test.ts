// A delete request by email (docs/release/delete-requests.md): the person handling it runs the
// runbook's own erase commands (src/erase-cli.ts, people/erase-command.ts), which set the same mark
// the app's delete all sets, and the server's job finishes the deletion through the same steps as
// DELETE /v1/me. The commands are read from the runbook, so the page and what it does cannot drift
// apart; `USER_ID` is the Clerk user id. The command is idempotent, needs `--yes` to change
// anything, and prints no name or email.

import { readFileSync } from 'node:fs';
import path from 'node:path';

import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { EXIT, parseArgs, runEraseCommand } from '../people/erase-command.js';
import { errorOf, harness, type Harness } from './support/harness.js';
import type { Someone } from './support/people.js';
import { testDb, type TestDb } from './support/pglite-db.js';
import { joinsNow, seasonGroup, setClock } from './support/season.js';

const RUNBOOK = path.resolve(__dirname, '../../../docs/release/delete-requests.md');
const FINISH_AFTER_MS = 10 * 60_000;

let db: TestDb;
beforeAll(async () => {
  db = await testDb();
});
afterAll(() => db.close());

/** The runbook's command blocks, in order, as each one's arguments after `npm run erase --`. */
function runbookCommands(): string[][] {
  const text = readFileSync(RUNBOOK, 'utf8');
  return [...text.matchAll(/```bash\n([\s\S]*?)```/g)].map((match) => {
    const line = (match[1] ?? '').trim();
    expect(line).toMatch(/^npm run erase -- /);
    return line.replace(/^npm run erase -- /, '').split(' ');
  });
}

type Ran = Readonly<{ code: number; out: string[]; err: string[] }>;

async function erase(h: Harness, args: readonly string[], who: Someone): Promise<Ran> {
  const out: string[] = [];
  const err: string[] = [];
  const argv = args.map((arg) => (arg === 'USER_ID' ? who.clerkUserId : arg));
  const code = await runEraseCommand(argv, {
    erasing: h.deps.erasing,
    now: () => h.clock.now,
    out: (line) => out.push(line),
    err: (line) => err.push(line),
  });
  return { code, out, err };
}

async function rowOf(who: Someone): Promise<readonly unknown[]> {
  return (await db.query('SELECT id FROM people WHERE id = $1', [who.id])).rows;
}

describe('docs/release/delete-requests.md: deleting an account on request', () => {
  const [look, mark] = runbookCommands();

  it('holds one look and one mark, and no SQL', () => {
    expect(runbookCommands()).toEqual([
      ['status', 'USER_ID'],
      ['start', 'USER_ID', '--yes'],
    ]);
    expect(readFileSync(RUNBOOK, 'utf8')).not.toMatch(/```sql/);
  });

  it('the mark freezes the account, and the job deletes it ten minutes later as delete all does', async () => {
    const h = await harness(db);
    setClock(h, '2027-01-04T06:00:00Z');
    const { sam } = await seasonGroup(h);
    const ana = await joinsNow(h, sam, 'Ana');

    const first = await erase(h, look ?? [], ana);
    expect(first.code).toBe(EXIT.ok);
    expect(first.out).toEqual([`erase status: not deleting: person ${ana.id} has no delete begun.`]);

    const marked = await erase(h, mark ?? [], ana);
    expect(marked.out[0]).toMatch(/^erase start: marked: /);
    const again = await erase(h, mark ?? [], ana);
    expect(again.out[0]).toMatch(/^erase start: nothing changed: deleting: /);
    expect(again.code).toBe(EXIT.ok);

    const me = await h.request({ method: 'GET', url: '/v1/me', headers: ana.headers });
    expect(errorOf(me).code).toBe('erase_in_progress');
    expect((await erase(h, look ?? [], ana)).out[0]).toContain('Automatos done: no; Clerk done: no;');

    await h.jobs();
    expect(await rowOf(ana)).toHaveLength(1);

    setClock(h, new Date(h.clock.now.getTime() + FINISH_AFTER_MS + 1000).toISOString());
    await h.jobs();
    expect(await rowOf(ana)).toEqual([]);
    expect(h.core.world.erased).toEqual([ana.id]);
    expect(h.clerkUsers.deleted).toEqual([ana.clerkUserId]);
    expect(await rowOf(sam)).toHaveLength(1);

    expect((await erase(h, look ?? [], ana)).out[0]).toMatch(/^erase status: deleted: /);
    expect((await erase(h, mark ?? [], ana)).out[0]).toMatch(/^erase start: nothing changed: deleted: /);
  });

  it('says so, and changes nothing, for an account the server never saw', async () => {
    const h = await harness(db);
    const stranger = { token: '', clerkUserId: 'user_neverseen', id: 'fourteen:none', headers: {} };
    const status = await erase(h, look ?? [], stranger);
    expect(status.code).toBe(EXIT.noAccount);
    expect(status.out[0]).toMatch(/^erase status: none: /);
    const start = await erase(h, mark ?? [], stranger);
    expect(start.code).toBe(EXIT.noAccount);
    expect(start.out[0]).toMatch(/^erase start: nothing changed: none: /);
  });

  it('changes nothing without --yes, and refuses anything else', async () => {
    const h = await harness(db);
    setClock(h, '2027-01-04T06:00:00Z');
    const { sam } = await seasonGroup(h);
    const unsure = await erase(h, ['start', 'USER_ID'], sam);
    expect(unsure.code).toBe(EXIT.usage);
    expect(unsure.err[0]).toMatch(/nothing changed/);
    expect((await erase(h, look ?? [], sam)).out[0]).toMatch(/^erase status: not deleting/);
    for (const argv of [[], ['stop', 'user_a'], ['status'], ['status', 'user a'], ['status', 'user_a', '--yes'], ['start', 'user_a', '--yes', 'x']]) {
      expect('problem' in parseArgs(argv)).toBe(true);
    }
  });

  it('prints no name or email, only the person’s id and times', async () => {
    const h = await harness(db);
    setClock(h, '2027-01-04T06:00:00Z');
    const { sam } = await seasonGroup(h);
    const lines = [...(await erase(h, look ?? [], sam)).out, ...(await erase(h, mark ?? [], sam)).out, ...(await erase(h, look ?? [], sam)).out];
    const printed = lines.join('\n');
    expect(printed).not.toContain('Sam');
    expect(printed).not.toContain('@');
    expect(printed).not.toContain(sam.clerkUserId);
  });
});
