// The store's list of screenshots while the app runs on an iPad (PRD-009 US-906): the 13-inch set is
// asked for and said to be owed, and the listing never says the iPad's screens are still to come.

import { describe, expect, it } from 'vitest';

import { readRepoFile } from './support/tree';

const listing = readRepoFile('docs/release/store-listing.md');
const app = JSON.parse(readRepoFile('app.json')) as {
  expo: { ios: { supportsTablet?: boolean } };
};

describe('the iPad’s screenshots', () => {
  it('are asked for in the 13-inch size while the app runs on an iPad', () => {
    expect(app.expo.ios.supportsTablet).toBe(true);
    expect(listing).toContain('The 13-inch iPad set: 2064 x 2752 or 2048 x 2732');
  });

  it('are said to be owed, with the screens built', () => {
    const line = listing.replace(/\s+/g, ' ');
    expect(line).toContain('The iPad’s screens are built; its screenshots are owed');
    expect(line).not.toContain('they are taken once those screens are built');
  });
});
