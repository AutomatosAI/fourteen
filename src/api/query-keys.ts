// Every TanStack Query key the app uses (D-CACHE, K5): features build their keys here. Each family
// also says whether it may be persisted (query-client.ts): an allowlist, so a key no family claims
// is never written to the phone. The template's families (workspace, discovery, board, chat and
// the rest) went with the features that read them. Fourteen's: the person (me), their group, and
// what an invite code names.

import type { QueryKey } from '@tanstack/react-query';

export const queryKeys = Object.freeze({
  /** GET /v1/me: the person signed in, as the server knows them (routes.ts). */
  me: () => ['me'] as const,
  /** GET /v1/groups/current: the person's group (src/group/routes.ts). */
  group: () => ['group', 'current'] as const,
  /** GET /v1/invites/{code}: what Join shows before the person joins. */
  invite: (code: string) => ['invite', code] as const,
});

type Segment = string;

export type KeyFamilyName = 'me' | 'group' | 'invite';

type KeyFamily = {
  /** The key's leading segments; every key the family's builder makes starts with them. */
  readonly pattern: readonly Segment[];
  /**
   * May the encrypted cache keep it across launches (D-CACHE)? Lists that make a cold start
   * useful offline: yes. A person's own record: never. What a persisted list keeps is what its zod
   * schema keeps, so those schemas parse only the fields the list shows.
   */
  readonly persist: boolean;
};

/**
 * No family is persisted yet, so the saved cache (src/app-state/query-root.tsx) writes and restores
 * nothing; it is kept, bound to the session's owner, for the first family that may be kept. The
 * person, their consent and their group are read afresh on every launch: the onboarding gate must
 * never decide on a saved answer.
 */
export const KEY_FAMILIES: Readonly<Record<KeyFamilyName, KeyFamily>> = Object.freeze({
  me: { pattern: ['me'], persist: false },
  group: { pattern: ['group'], persist: false },
  invite: { pattern: ['invite'], persist: false },
});

const FAMILY_NAMES = Object.keys(KEY_FAMILIES) as readonly KeyFamilyName[];

function startsWith(key: QueryKey, pattern: readonly Segment[]): boolean {
  return key.length >= pattern.length && pattern.every((segment, index) => segment === key[index]);
}

/** Does this key belong to that family? For invalidations that span families. */
export function matchesFamily(name: KeyFamilyName, key: QueryKey): boolean {
  return startsWith(key, KEY_FAMILIES[name].pattern);
}

/** The family a key belongs to, or null for a key no family claims. */
export function familyOf(key: QueryKey): KeyFamilyName | null {
  return FAMILY_NAMES.find((name) => matchesFamily(name, key)) ?? null;
}

/** Only keys of a family marked persist; anything unclaimed stays in memory. */
export function isPersistableKey(key: QueryKey): boolean {
  const name = familyOf(key);
  return name !== null && KEY_FAMILIES[name].persist;
}
