import { describe, expect, it } from 'vitest';

import {
  KEY_FAMILIES,
  familyOf,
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

  it('persists none of them: the gate decides on a fresh answer every launch', () => {
    for (const key of Object.values(SAMPLES)) expect(isPersistableKey(key)).toBe(false);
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
