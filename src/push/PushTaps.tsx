// A tap on a push (US-116, C-21), mounted once in the tabs layout, where the group chat can be
// opened: for a push about one of the person's groups it puts that group on screen (PRD-003
// US-301), then opens the Group place at the item the push names, or at the chat's newest page
// (tap.ts); a push for a group the person is no longer in opens nothing. The week's challenge and
// a friend's plan open Today, of that group, read again: "Training now" is about this minute; a league
// crown opens its League view on Boards. The person's groups are GET /v1/me's: unknown while
// it loads (the tap that opened the app waits for them), none when they are in no group.

import { useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { useCallback, useMemo } from 'react';

import { queryKeys } from '../api/query-keys';
import { chatTapParams } from '../chat/params';
import { routes } from '../navigation/routes';
import { groupsOf } from '../group/on-screen';
import { usePickGroup } from '../group/use-on-screen';
import { leagueParams } from '../league/params';
import { useMe } from '../onboarding/use-me';
import type { TapTarget } from './tap';
import { usePushTaps } from './use-push';

let taps = 0;

export function PushTaps() {
  const router = useRouter();
  const me = useMe().data;
  const pick = usePickGroup();
  const queryClient = useQueryClient();
  const groupIds = useMemo(
    () => (me === undefined ? undefined : groupsOf(me).map((group) => group.id)),
    [me],
  );
  const open = useCallback(
    (target: Exclude<TapTarget, { kind: 'nowhere' }>, groupId: string) => {
      pick(groupId);
      if (target.kind === 'today') {
        router.navigate(routes.today);
        void queryClient.invalidateQueries({ queryKey: queryKeys.today(groupId) });
        return;
      }
      taps += 1;
      if (target.kind === 'league') {
        router.navigate({ pathname: routes.boards, params: leagueParams(`push-${taps}`) });
        return;
      }
      const itemId = target.kind === 'chat_item' ? target.itemId : null;
      router.navigate({ pathname: routes.group, params: chatTapParams(String(taps), itemId) });
    },
    [router, pick, queryClient],
  );
  usePushTaps(groupIds, open);
  return null;
}
