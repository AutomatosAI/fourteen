// What stays on the iPhone after a session that ended by itself, by the one switch there is
// (keep-after-ended.ts): with it on, whose watch it was, so the same person's unsent answers are taken;
// with it off, nothing, and the watch is cleared of everything as at a sign-out.

import { describe, expect, it } from 'vitest';

import { advanceGeneration } from '../../session/generation';
import { KEEP_AFTER_ENDED } from '../keep-after-ended';
import { LINK_STORAGE_KEY } from '../kept';
import { TOM, watchKit, type Kit } from './kit';

const DRY = { day: '2027-06-17', answer: 'dry' } as const;

async function endedKit(keepAfterEnded: boolean): Promise<Kit> {
  const kit = watchKit({ keepAfterEnded });
  await kit.opened();
  return kit;
}

/** What src/session/leave.ts does when the session has ended: the store emptied, then the watch. */
async function end(kit: Kit): Promise<void> {
  advanceGeneration();
  kit.store.keys().forEach((key) => kit.store.removeItem(key));
  kit.link.leave('ended');
  await kit.watch.settle();
}

/** The same person is back, and the watch sends an answer it was keeping under the mark it had. */
async function backWith(kit: Kit, mark: string): Promise<void> {
  await kit.link.person(TOM);
  kit.watch.says.facts(kit.text('dry', DRY, { mark }));
  await kit.watch.settle();
}

describe('kept', () => {
  it('the mark, and an answer the watch had not sent is taken when they are back', async () => {
    const kit = await endedKit(true);
    const mark = kit.mark();
    await end(kit);
    expect(kit.watch.context()).toMatchObject([{ kind: 'clear', mark }]);
    expect(kit.kept.link.get()).toMatchObject({ mark, ended: true });
    await backWith(kit, mark);
    expect(kit.mark()).toBe(mark);
    expect(kit.phone.dry).toBe(1);
  });
});

describe('not kept', () => {
  it('no mark, no id and no print; the clear takes everything off the watch', async () => {
    const kit = await endedKit(false);
    const mark = kit.mark();
    await end(kit);
    expect(kit.watch.context()).toMatchObject([{ kind: 'clear', mark: null }]);
    expect(kit.kept.link.get()).toBeNull();
    const left = kit.store.keys().map((key) => kit.store.getItem(key));
    expect(left.join()).not.toContain(mark);
    await backWith(kit, mark);
    expect(kit.mark()).not.toBe(mark);
    expect(kit.phone.dry).toBe(0);
  });

  it('nor when Clerk says so first, with no leave', async () => {
    const kit = await endedKit(false);
    kit.link.signedOut();
    await kit.watch.settle();
    expect(kit.watch.context()).toMatchObject([{ kind: 'clear', mark: null }]);
    expect(kit.kept.link.get()).toBeNull();
  });

  it('nor what was kept before the switch was turned off', async () => {
    const before = await endedKit(true);
    const mark = before.mark();
    await end(before);
    expect(before.store.getItem(LINK_STORAGE_KEY)).toContain(mark);
    const kit = watchKit({ store: before.store, keepAfterEnded: false });
    kit.link.start();
    kit.link.signedOut();
    await kit.watch.settle();
    expect(kit.watch.context()).toMatchObject([{ kind: 'clear', mark: null }]);
    expect(kit.store.getItem(LINK_STORAGE_KEY)).toBeNull();
    await kit.link.person(TOM);
    expect(kit.mark()).not.toBe(mark);
  });
});

it('the switch is on until the owner says no', () => {
  expect(KEEP_AFTER_ENDED).toBe(true);
});
