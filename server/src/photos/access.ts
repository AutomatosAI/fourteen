// Who may see a photo (docs/api.md, "Photos"; "What the group sees"; "Block"). One answer for every
// reader, used by GET /v1/photos/{id}; a photo they may not see is the same 404 as one that is not
// there, so an id tells nothing.
//
// - Its own person always (an upload not yet attached, Chef's picture, their own posts).
// - Anyone else only while it is attached in a group, and only a current member of that group (any
//   of the reader's groups: the photo's own group decides, never the one on the reader's screen):
//   never one who blocked its person (any membership that person had in the group), and for a
//   check-in's picture never while its person does not share check-ins, as for the check-in line.
// - Never a public or guessable address: every read is signed in, and an id is a random UUID.

import type { AppDeps } from '../deps.js';
import { sharingOf } from '../groups/sharing.js';
import type { PersonId } from '../people/ids.js';
import type { Photo } from './store.js';

type Deps = Pick<AppDeps, 'groups' | 'safety' | 'now'>;

export async function mayRead(deps: Deps, reader: PersonId, photo: Photo): Promise<boolean> {
  if (photo.personId === reader) return true;
  const inGroup = photo.use === 'chat' || photo.use === 'check_in' || photo.use === 'message';
  return (
    inGroup &&
    photo.groupId !== null &&
    photo.memberId !== null &&
    memberMayRead(deps, reader, { ...photo, groupId: photo.groupId, memberId: photo.memberId })
  );
}

/** Another member of the photo's group: not blocked, and a check-in's picture only while it is shared. */
async function memberMayRead(
  deps: Deps,
  reader: PersonId,
  photo: Photo & Readonly<{ groupId: string; memberId: string }>,
): Promise<boolean> {
  const memberships = await deps.groups.membershipsOf(reader);
  if (!memberships.some((membership) => membership.groupId === photo.groupId)) return false;
  const blocked = await deps.safety.blocks.viewOf(reader, photo.groupId);
  if (blocked.members.has(photo.memberId)) return false;
  if (photo.use !== 'check_in') return true;
  const state = await deps.groups.stateOf(photo.groupId, deps.now());
  const owner = state.members.find((member) => member.memberId === photo.memberId);
  return owner !== undefined && sharingOf(owner).checkIns;
}
