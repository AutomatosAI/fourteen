import { readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';

import { describe, expect, it } from 'vitest';

import {
  GROUP_SCOPED_FAMILIES,
  KEY_FAMILIES,
  familyOf,
  groupOfKey,
  isPersistableKey,
  matchesFamily,
  queryKeys,
  type KeyFamilyName,
} from '../query-keys';

/** One key per family, built the way the features build them. */
const SAMPLES: Readonly<Record<KeyFamilyName, readonly unknown[]>> = {
  me: queryKeys.me(),
  group: queryKeys.group(),
  invite: queryKeys.invite('K7M2QX'),
  today: queryKeys.today(),
  boards: queryKeys.boards(),
  days: queryKeys.days('2027-01-01', '2027-01-31'),
  memories: queryKeys.memories(),
  chat: queryKeys.chat(),
  sharing: queryKeys.sharing(),
  notifications: queryKeys.notifications(),
  blocks: queryKeys.blocks(),
  book: queryKeys.book(),
  bookLibrary: queryKeys.bookLibrary(['item', 'chef-red-lentil-soup']),
  moves: queryKeys.moves(['Goblet squat']),
  library: queryKeys.library(['search', 'squat', '', '']),
  recipeFigure: queryKeys.recipeFigure(['2', '12345:200']),
  dinners: queryKeys.dinners('2027-01-18'),
  programmes: queryKeys.programmes(),
  weekPlan: queryKeys.weekPlan('2027-01-18'),
  league: queryKeys.league(),
  together: queryKeys.together(),
  groupDinners: queryKeys.groupDinners('2027-02-01'),
  recipePicture: queryKeys.recipePicture('0123456789abcdef0123456789abcdef'),
};

describe('query keys', () => {
  it('has a builder for every family and a family for every builder', () => {
    expect(Object.keys(SAMPLES).sort()).toEqual(Object.keys(KEY_FAMILIES).sort());
    expect(Object.keys(queryKeys).sort()).toEqual(Object.keys(KEY_FAMILIES).sort());
  });

  it.each(Object.entries(SAMPLES))(
    '%s: its key belongs to it and to no other family',
    (name, key) => {
      expect(familyOf(key)).toBe(name);
      const claimedBy = (Object.keys(KEY_FAMILIES) as KeyFamilyName[]).filter((family) =>
        matchesFamily(family, key),
      );
      expect(claimedBy).toEqual([name]);
    },
  );

  it('builds the me, group and invite keys', () => {
    expect(queryKeys.me()).toEqual(['me']);
    expect(queryKeys.group()).toEqual(['group', 'current']);
    expect(queryKeys.invite('K7M2QX')).toEqual(['invite', 'K7M2QX']);
  });

  it('never persists what the gate decides on: the person, the group, an invite', () => {
    for (const key of [SAMPLES.me, SAMPLES.group, SAMPLES.invite]) {
      expect(isPersistableKey(key)).toBe(false);
    }
  });

  it('never persists the person’s settings: what the group sees, notifications, blocks', () => {
    for (const key of [SAMPLES.sharing, SAMPLES.notifications, SAMPLES.blocks]) {
      expect(isPersistableKey(key)).toBe(false);
    }
  });

  it('keeps Today, the boards and the month, for a phone with no signal', () => {
    for (const key of [SAMPLES.today, SAMPLES.boards, SAMPLES.days]) {
      expect(isPersistableKey(key)).toBe(true);
    }
    expect(queryKeys.days('2027-01-01', '2027-01-31')).toEqual([
      'days',
      '2027-01-01',
      '2027-01-31',
    ]);
  });

  it('keeps the book, so a saved workout can be followed with no signal', () => {
    expect(isPersistableKey(SAMPLES.book)).toBe(true);
    expect(queryKeys.book()).toEqual(['book']);
  });

  it('keeps the recipes and workouts library, so a workout opened before can be followed too', () => {
    expect(isPersistableKey(SAMPLES.bookLibrary)).toBe(true);
    expect(queryKeys.bookLibrary(['list'])).toEqual(['book-library', 'list']);
  });

  it('keeps the week’s dinners, so the shopping list is there in a shop with no signal', () => {
    expect(isPersistableKey(SAMPLES.dinners)).toBe(true);
    expect(queryKeys.dinners('2027-01-18')).toEqual(['dinners', '2027-01-18']);
  });

  it('keeps the week plan, so who is in is there with no signal', () => {
    expect(isPersistableKey(SAMPLES.weekPlan)).toBe(true);
    expect(queryKeys.weekPlan('2027-01-18')).toEqual(['week-plan', '2027-01-18']);
  });

  it('keeps a group’s dinners for the shop, but never a room or a picture’s bytes', () => {
    expect(isPersistableKey(SAMPLES.groupDinners)).toBe(true);
    expect(isPersistableKey(SAMPLES.together)).toBe(false);
    expect(isPersistableKey(SAMPLES.recipePicture)).toBe(false);
  });

  it('claims no key outside the families', () => {
    expect(familyOf(['workspace'])).toBeNull();
    expect(familyOf(['mine'])).toBeNull();
    expect(familyOf([])).toBeNull();
  });

  it('matches a longer key that starts with the family', () => {
    expect(matchesFamily('me', ['me', 'profile'])).toBe(true);
    expect(matchesFamily('me', ['you'])).toBe(false);
  });
});

describe('the persist filter', () => {
  it("never persists the person's own record", () => {
    expect(KEY_FAMILIES.me.persist).toBe(false);
    expect(isPersistableKey(queryKeys.me())).toBe(false);
  });

  it('never persists a key no family claims (an allowlist)', () => {
    expect(isPersistableKey(['workspace'])).toBe(false);
    expect(isPersistableKey([])).toBe(false);
  });
});

// PRD-003 US-301: nothing kept on the phone for one group is ever drawn for another.
describe('the keys about one group', () => {
  const GROUP = 'g-2';
  /** Each group-scoped family's key for GROUP, built the way the hooks build it. */
  const FOR_GROUP: Readonly<Record<string, readonly unknown[]>> = {
    group: queryKeys.group(GROUP),
    today: queryKeys.today(GROUP),
    boards: queryKeys.boards(GROUP),
    days: queryKeys.days('2027-01-01', '2027-01-31', GROUP),
    chat: queryKeys.chat(GROUP),
    sharing: queryKeys.sharing(GROUP),
    notifications: queryKeys.notifications(GROUP),
    blocks: queryKeys.blocks(GROUP),
    book: queryKeys.book(GROUP),
    weekPlan: queryKeys.weekPlan('2027-01-18', GROUP),
    league: queryKeys.league(GROUP),
    together: queryKeys.together(GROUP),
    groupDinners: queryKeys.groupDinners('2027-02-01', GROUP),
  };

  it('are these families: every one about a group, and not the person’s own', () => {
    expect([...GROUP_SCOPED_FAMILIES].sort()).toEqual(Object.keys(FOR_GROUP).sort());
    for (const name of ['me', 'memories', 'invite', 'dinners'] as const) {
      expect(GROUP_SCOPED_FAMILIES).not.toContain(name);
    }
  });

  it.each(Object.entries(FOR_GROUP))('%s: its key ends with the group’s id', (name, key) => {
    expect(key[key.length - 1]).toBe(GROUP);
    expect(familyOf(key)).toBe(name);
    expect(groupOfKey(key)).toBe(GROUP);
  });

  it('a key with no group is the family’s own (every group’s copy), and names no group', () => {
    expect(queryKeys.today()).toEqual(['today']);
    expect(groupOfKey(queryKeys.today())).toBeNull();
    expect(groupOfKey(queryKeys.days('2027-01-01', '2027-01-31'))).toBeNull();
    expect(groupOfKey(queryKeys.me())).toBeNull();
    expect(matchesFamily('today', queryKeys.today(GROUP))).toBe(true);
  });

  it('two groups’ keys differ in every family', () => {
    for (const [name, key] of Object.entries(FOR_GROUP)) {
      expect(key, name).not.toEqual([...key.slice(0, -1), 'g-1']);
    }
  });

  /** Every .ts and .tsx under src, tests left out. */
  function sources(dir: string): string[] {
    return readdirSync(dir).flatMap((entry) => {
      const full = path.join(dir, entry);
      if (statSync(full).isDirectory()) return entry === '__tests__' ? [] : sources(full);
      return /\.(ts|tsx)$/.test(entry) ? [full] : [];
    });
  }

  const SRC = path.resolve(__dirname, '../..');
  const READ =
    /(useQuery|useInfiniteQuery|useSuspenseQuery|fetchQuery|prefetchQuery|setQueryData|getQueryData)(<[^>]*>)?\(/g;
  const BUILDER = /queryKeys\.(\w+)\(([^)]*)\)/;
  /** How many arguments a key that names its group takes. */
  const NAMED_ARGS: Readonly<Record<string, number>> = {
    days: 3,
    weekPlan: 2,
    groupDinners: 2,
  };

  /** Where the call names its key: its first argument, or its options up to the query function. */
  function keyPart(after: string): string {
    if (after.trimStart().startsWith('{')) return after.split('queryFn')[0] ?? '';
    return after.split(',')[0] ?? '';
  }

  it('every read or write of one key in the app names its group (a source audit)', () => {
    const unnamed: string[] = [];
    for (const file of sources(SRC)) {
      const code = readFileSync(file, 'utf8');
      for (const match of code.matchAll(READ)) {
        const call = keyPart(code.slice(match.index + match[0].length, match.index + 240));
        const built = BUILDER.exec(call);
        expect(call, `${file}: a literal key`).not.toMatch(/^\s*\[|queryKey:\s*\[/);
        if (built === null) continue;
        const [, family = '', args = ''] = built;
        if (!(GROUP_SCOPED_FAMILIES as readonly string[]).includes(family)) continue;
        const count = args.trim() === '' ? 0 : args.split(',').length;
        if (count < (NAMED_ARGS[family] ?? 1))
          unnamed.push(`${path.relative(SRC, file)}: ${family}`);
      }
    }
    expect(unnamed).toEqual([]);
  });
});
