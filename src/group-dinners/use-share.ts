// Sharing the person's kept week (share.ts) wired to the app: one press at a time, the wording asked
// for first, and what came of it kept, asked or said. Nothing is written once the person has left.

import { useState } from 'react';

import { userMessage } from '../api/errors';
import { useMoreFirst } from '../consent/MoreFirst';
import { SHARED_WORDING } from '../consent/late-wordings';
import type { MyGroup } from '../group/on-screen';
import { useOneAtATime } from '../lib/one-at-a-time';
import { liveNow } from '../session/generation';
import { useToast } from '../ui';
import { readGroupDinners, shareDinners } from './api';
import { replaceShared, saysOf, shareWeek, type ShareCalls, type ShareResult } from './share';
import { useClientFor, useGroupDinnerChanges } from './use-group-dinners';

export type Asking = Readonly<{ group: MyGroup; body: string }>;

type Note = Readonly<{ groupId: string; words: string }>;

/** Puts a result where it belongs: the cache and a toast, a question, the sheet or a line. */
function useSettle(week: string) {
  const toast = useToast();
  const { apply, reread } = useGroupDinnerChanges();
  const [asking, setAsking] = useState<Asking | null>(null);
  const [note, setNote] = useState<Note | null>(null);
  const settle = async (group: MyGroup, result: ShareResult, onConsent: () => void) => {
    const says = saysOf(result, group.name, userMessage);
    setNote(says.kind === 'note' ? { groupId: group.id, words: says.words } : null);
    setAsking(says.kind === 'ask' ? { group, body: says.body } : null);
    if (says.kind === 'consent') onConsent();
    if (says.kind === 'done') toast.show(says.words);
    if (result.kind !== 'shared') return;
    const place = { week, groupId: group.id };
    await apply(place, () => result.dinners);
    await reread(place);
  };
  return { settle, asking, note, dismiss: () => setAsking(null) };
}

export function useShare(week: string) {
  const clientFor = useClientFor();
  const more = useMoreFirst(SHARED_WORDING);
  const once = useOneAtATime();
  const [busy, setBusy] = useState(false);
  const { settle, asking, note, dismiss } = useSettle(week);
  const callsFor = ({ id }: MyGroup): ShareCalls => ({
    share: (replace) => shareDinners(clientFor(id), week, replace),
    read: () => readGroupDinners(clientFor(id), week),
  });
  const run = (group: MyGroup, ask: () => Promise<ShareResult>) =>
    once((done) => {
      const live = liveNow();
      setBusy(true);
      void ask()
        .then((result) =>
          live() ? settle(group, result, () => more.ask(() => run(group, ask))) : undefined,
        )
        .finally(() => {
          setBusy(false);
          done();
        });
    });
  const share = (group: MyGroup, again: boolean) => {
    const who = { owner: group.role === 'owner', again };
    more.first(() => run(group, () => shareWeek(callsFor(group), who)));
  };
  const replace = () => {
    if (asking === null) return;
    const { group } = asking;
    dismiss();
    run(group, () => replaceShared(callsFor(group)));
  };
  return { share, replace, dismiss, asking, note, busy, more };
}
