// Who else in the group is training now, as Today shows it (docs/api.md, "Training now"): the other
// members whose start is under 90 minutes old, while they still tell this group (`tellsOnStart`:
// the switch on, check-ins shared, not stepped back) and neither of the two blocked the other. The
// reader's own start is not listed: the card asks "Join in?".

import type { MemberRef, Viewer } from '../challenges/view.js';
import { seesTraining } from '../challenges/view.js';
import type { AppDeps } from '../deps.js';
import { tellsOnStart } from '../groups/sharing.js';
import type { GroupState } from '../groups/store.js';
import { TRAINING_SHOWN_MS } from './store.js';

export async function trainingNowOf(deps: Pick<AppDeps, 'training'>, state: GroupState, viewer: Viewer, now: Date): Promise<MemberRef[]> {
  const started = await deps.training.startedIn(state.id, new Date(now.getTime() - TRAINING_SHOWN_MS));
  return started.flatMap((memberId) => {
    const member = state.members.find((one) => one.memberId === memberId);
    if (member === undefined || memberId === viewer.memberId) return [];
    if (!tellsOnStart(member) || !seesTraining(viewer, memberId)) return [];
    return [{ memberId, displayName: member.displayName, you: false }];
  });
}
