// A tap on a push (US-116, C-21), mounted once in the tabs layout, where the group chat can be
// opened: for a push about the person's current group it opens the Group place at the item the push
// names, or at the chat's newest page (tap.ts); a push for a group the person is no longer in opens
// nothing. The week's challenge and a friend's plan open Today. The person's group is GET /v1/me's: unknown while it loads (the tap that opened the app
// waits for it), none when they are in no group.

import { useRouter } from 'expo-router';
import { useCallback } from 'react';

import { chatTapParams } from '../chat/params';
import { routes } from '../navigation/routes';
import { useMe } from '../onboarding/use-me';
import type { TapTarget } from './tap';
import { usePushTaps } from './use-push';

let taps = 0;

export function PushTaps() {
  const router = useRouter();
  const me = useMe().data;
  const groupId = me === undefined ? undefined : (me.group?.id ?? null);
  const open = useCallback(
    (target: Exclude<TapTarget, { kind: 'nowhere' }>) => {
      if (target.kind === 'today') {
        router.navigate(routes.today);
        return;
      }
      taps += 1;
      const itemId = target.kind === 'chat_item' ? target.itemId : null;
      router.navigate({ pathname: routes.group, params: chatTapParams(String(taps), itemId) });
    },
    [router],
  );
  usePushTaps(groupId, open);
  return null;
}
