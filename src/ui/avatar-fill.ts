// Which of the six initials fills a person's disc takes, pure: the person's own disc always takes
// avatar3 (the design file's "yours"), and everyone else one of the other five, chosen from their
// name so the same name keeps the same fill on every screen. Drawing only: the name is always said
// in words beside the disc, so the fill never carries the meaning alone.

import { AVATAR_ROLES, type AvatarRole } from '../styles/tokens';

const YOURS: AvatarRole = 'avatar3';
const OTHERS: readonly AvatarRole[] = Object.freeze(AVATAR_ROLES.filter((role) => role !== YOURS));
const HASH_STEP = 31;
const HASH_MOD = 2 ** 31;

/** A small stable number from a name: the same for the same name, on every phone. */
function hashOf(name: string): number {
  return [...name].reduce(
    (hash, char) => (hash * HASH_STEP + (char.codePointAt(0) ?? 0)) % HASH_MOD,
    0,
  );
}

export function avatarRole(name: string, you = false): AvatarRole {
  if (you) return YOURS;
  return OTHERS[hashOf(name.trim().toLowerCase()) % OTHERS.length] ?? YOURS;
}
