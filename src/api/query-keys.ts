// Every TanStack Query key the app uses (D-CACHE, K5): features build their keys here. Each family
// also says whether it may be persisted (query-client.ts): an allowlist, so a key no family claims
// is never written to the phone. The template's families (workspace, discovery, board, chat and
// the rest) went with the features that read them. Fourteen's: the person (me), their group, what
// an invite code names, Today, the boards, the person's own days (Me's month), what Auto knows
// (the person's memories), the group chat's newest page, and their settings: what the group
// sees, their notifications and the people they blocked, and the book (workouts and recipes).
//
// More than one group (PRD-003 US-301): every family about one group (GROUP_SCOPED_FAMILIES) ends
// its key with that group's id, so nothing kept for one group is ever drawn for another. Its
// builder takes the id last: given, the key names that group; left out, the key is the family's
// own leading segments (or, for the days, those of one range), which an invalidation uses to make
// every group's copy stale at once. A read always names its group (src/api/__tests__/query-keys
// audits the sources for it).

import type { QueryKey } from '@tanstack/react-query';

/** A group-scoped key: the family's segments, then the group's id when one is named. */
function withGroup(segments: readonly string[], groupId: string | undefined): readonly string[] {
  return Object.freeze(groupId === undefined ? [...segments] : [...segments, groupId]);
}

export const queryKeys = Object.freeze({
  /** GET /v1/me: the person signed in, as the server knows them (routes.ts). */
  me: () => ['me'] as const,
  /** GET /v1/groups/current: one of the person's groups (src/group/routes.ts). */
  group: (groupId?: string) => withGroup(['group', 'current'], groupId),
  /** GET /v1/invites/{code}: what Join shows before the person joins. */
  invite: (code: string) => ['invite', code] as const,
  /** GET /v1/today: everything Today shows (src/today/routes.ts). */
  today: (groupId?: string) => withGroup(['today'], groupId),
  /** GET /v1/boards: every board in one answer (src/boards/routes.ts). */
  boards: (groupId?: string) => withGroup(['boards'], groupId),
  /** GET /v1/me/days: the person's own days from `from` to `to` (src/me/routes.ts). */
  days: (from: string, to: string, groupId?: string) => withGroup(['days', from, to], groupId),
  /** GET /v1/memories: what Auto knows about the person (src/memories/routes.ts). */
  memories: () => ['memories'] as const,
  /** GET /v1/groups/current/chat: the timeline as far as its newest page (src/chat/routes.ts). */
  chat: (groupId?: string) => withGroup(['chat', 'newest'], groupId),
  /** GET /v1/me/sharing: the person's switches for what the group sees (src/sharing). */
  sharing: (groupId?: string) => withGroup(['sharing'], groupId),
  /** GET /v1/me/notifications: friends' check-ins, quiet hours and the mute (src/push). */
  notifications: (groupId?: string) => withGroup(['notifications'], groupId),
  /** GET /v1/blocks: the people the person blocked who are in any of their groups now (src/blocks). */
  blocks: (groupId?: string) => withGroup(['blocks'], groupId),
  /** GET /v1/book: the person's own workouts and recipes and the group's book (src/book). */
  book: (groupId?: string) => withGroup(['book'], groupId),
  /**
   * The recipes and workouts library (src/book/library/routes.ts): its list, or one item by its id.
   * About no person and no group.
   */
  bookLibrary: (segments: readonly string[]) => Object.freeze(['book-library', ...segments]),
  /** POST /v1/moves/lookup: the pictures and steps there are for these moves (src/moves/routes.ts). */
  moves: (names: readonly string[]) => Object.freeze(['moves', ...names]),
  /**
   * The moves library (src/library/routes.ts): a search by its words and filters, the filters, or one
   * move by its number. About no person and no group.
   */
  library: (segments: readonly string[]) => Object.freeze(['library', ...segments]),
  /** POST /v1/recipe-figures: a recipe's figure, by its portions and foods (src/recipe-figures). */
  recipeFigure: (ask: readonly string[]) => Object.freeze(['recipe-figure', ...ask]),
  /** GET /v1/dinners/{week}: the person's dinners for a week, by its Monday (src/dinners). */
  dinners: (week: string) => ['dinners', week] as const,
  /** GET /v1/programmes: the person's programmes from Trainer (src/programmes/routes.ts). */
  programmes: () => ['programmes'] as const,
  /** GET /v1/week-plan: the person's week and the group's, by its Monday (src/week-plan). */
  weekPlan: (week: string, groupId?: string) => withGroup(['week-plan', week], groupId),
  /** GET /v1/leagues/current: the league the group plays, or that it plays none (src/league). */
  league: (groupId?: string) => withGroup(['league'], groupId),
  /** GET /v1/together/current: the group's room now, or that there is none (src/together). */
  together: (groupId?: string) => withGroup(['together'], groupId),
  /** GET /v1/groups/current/dinners/{week}: a group's dinners, by the week's Monday (src/group-dinners). */
  groupDinners: (week: string, groupId?: string) => withGroup(['group-dinners', week], groupId),
  /** GET /v1/book/library/pictures/{id}: a recipe's picture, by its id (src/book/library/routes.ts). */
  recipePicture: (id: string) => ['recipe-picture', id] as const,
});

type Segment = string;

export type KeyFamilyName =
  | 'me'
  | 'group'
  | 'invite'
  | 'today'
  | 'boards'
  | 'days'
  | 'memories'
  | 'chat'
  | 'sharing'
  | 'notifications'
  | 'blocks'
  | 'book'
  | 'bookLibrary'
  | 'moves'
  | 'library'
  | 'recipeFigure'
  | 'dinners'
  | 'programmes'
  | 'weekPlan'
  | 'league'
  | 'together'
  | 'groupDinners'
  | 'recipePicture';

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
 * Today, the boards and the person's own days are kept (C-08 out of date: "Showing what this phone
 * holds"), in the encrypted store, bound to the session's owner (src/app-state/query-root.tsx), and
 * so is the group chat as far as its newest page (older pages and the poll's additions live in
 * memory only; the coaches' words in it are screened when parsed, src/chat/schemas.ts). The
 * person, their consent and their group are read afresh on every launch: the onboarding gate must
 * never decide on a saved answer. What Auto knows is the person's alone and is never kept. The
 * person's settings (sharing, notifications, blocks) are read afresh too: a switch must never
 * show a saved state the server no longer holds. The book is kept, so a saved workout can be
 * followed at a gym with no signal; its words are screened when parsed (src/book/schemas.ts). So are
 * the recipes and workouts library's list and the items opened from it, screened the same way
 * (src/book/library/schemas.ts), and the steps of a workout's moves and their credits
 * (src/moves/schemas.ts), all about no person, and the
 * week's dinners, for the shopping list in a shop with no signal (src/dinners/schemas.ts; what is
 * ticked on it is never in this cache, src/dinners/ticks.ts), and the person's programmes, screened the
 * same way (src/programmes/schemas.ts): never where they are in one. So are a recipe's figures, numbers
 * about a dish and no person (src/recipe-figures). So is
 * the week plan, to see who is in with no signal; a big night kept as "Just me" is never in it
 * (src/big-nights/nights.ts). The league's table is kept as the boards are; its
 * code is only shown from an answer read since the app opened (src/league/LeagueView.tsx). The moves
 * library is not kept: it is a thousand moves to browse, read again when it is opened (src/library). A
 * room is not kept either: it is only ever as it is now (src/together). A group's dinners are, for the
 * same shop with no signal (src/group-dinners/schemas.ts, screened as they are parsed), with the ticks
 * the server sent. A recipe's picture is held in memory only: bytes never go in this cache.
 */
export const KEY_FAMILIES: Readonly<Record<KeyFamilyName, KeyFamily>> = Object.freeze({
  me: { pattern: ['me'], persist: false },
  group: { pattern: ['group'], persist: false },
  invite: { pattern: ['invite'], persist: false },
  today: { pattern: ['today'], persist: true },
  boards: { pattern: ['boards'], persist: true },
  days: { pattern: ['days'], persist: true },
  memories: { pattern: ['memories'], persist: false },
  chat: { pattern: ['chat'], persist: true },
  sharing: { pattern: ['sharing'], persist: false },
  notifications: { pattern: ['notifications'], persist: false },
  blocks: { pattern: ['blocks'], persist: false },
  book: { pattern: ['book'], persist: true },
  bookLibrary: { pattern: ['book-library'], persist: true },
  moves: { pattern: ['moves'], persist: true },
  library: { pattern: ['library'], persist: false },
  recipeFigure: { pattern: ['recipe-figure'], persist: true },
  dinners: { pattern: ['dinners'], persist: true },
  programmes: { pattern: ['programmes'], persist: true },
  weekPlan: { pattern: ['week-plan'], persist: true },
  league: { pattern: ['league'], persist: true },
  together: { pattern: ['together'], persist: false },
  groupDinners: { pattern: ['group-dinners'], persist: true },
  recipePicture: { pattern: ['recipe-picture'], persist: false },
});

const FAMILY_NAMES = Object.keys(KEY_FAMILIES) as readonly KeyFamilyName[];

/**
 * The families about one group: each key ends with the group's id. The person, their memories, their
 * dinners and an invite's preview are not about one group. The blocks are the person's across their groups; they
 * are read again for each group's screen, so a group just joined shows whom it shares.
 */
export const GROUP_SCOPED_FAMILIES: readonly KeyFamilyName[] = Object.freeze([
  'group',
  'today',
  'boards',
  'days',
  'chat',
  'sharing',
  'notifications',
  'blocks',
  'book',
  'weekPlan',
  'league',
  'together',
  'groupDinners',
]);

/** The group a group-scoped key names (its last segment), or null for any other key. */
export function groupOfKey(key: QueryKey): string | null {
  const name = familyOf(key);
  if (name === null || !GROUP_SCOPED_FAMILIES.includes(name)) return null;
  const last = key[key.length - 1];
  return key.length === fullLength(name) && typeof last === 'string' ? last : null;
}

/** The segments before the group's id where a family has more than its pattern. */
const LEADING: Partial<Record<KeyFamilyName, number>> = {
  group: 2,
  chat: 2,
  days: 3,
  weekPlan: 2,
  groupDinners: 2,
};

/** How many segments a family's key has when it names its group. */
function fullLength(name: KeyFamilyName): number {
  return (LEADING[name] ?? KEY_FAMILIES[name].pattern.length) + 1;
}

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
