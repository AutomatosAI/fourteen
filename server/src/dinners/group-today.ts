// Today's `dinnerTonight` (docs/api.md, "A group's dinners"): what the group's dinners have for the
// day on the group's own clock. Null with none shared, none that night, or a block between the reader
// and the one who shared them.

import type { Viewer } from '../challenges/view.js';
import type { AppDeps } from '../deps.js';
import type { GroupState } from '../groups/store.js';
import { dayOf, mondayOf } from '../scoring/calendar.js';
import { NIGHTS } from './content.js';
import type { DinnerTonight } from './shared-schemas.js';

export async function dinnerTonightOf(
  deps: Pick<AppDeps, 'chat'>,
  state: GroupState,
  viewer: Viewer,
  today: string,
): Promise<DinnerTonight | null> {
  const week = mondayOf(today);
  const shared = await deps.chat.dinners.group.read(state.id, week);
  if (shared === null || viewer.view.apart.has(shared.sharerId)) return null;
  const night = shared.content.nights.find((one) => one.day === NIGHTS[dayOf(today) - dayOf(week)]);
  const sharer = state.members.find((member) => member.memberId === shared.sharerId);
  if (night === undefined || sharer === undefined) return null;
  const by = { memberId: sharer.memberId, displayName: sharer.displayName, you: sharer.personId === viewer.personId };
  return { title: night.recipe.title, by };
}
