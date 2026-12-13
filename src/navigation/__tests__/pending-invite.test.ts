// An invite kept from a link (US-104): only a code that can be one is kept, in capitals; it is
// offered once. Leaving the session forgets it: src/session/__tests__/leave.test.ts.

import { afterEach, describe, expect, it } from 'vitest';

import { keepInvite, pendingInvite, takeInvite } from '../pending-invite';

afterEach(() => {
  takeInvite();
});

describe('the invite kept from a link', () => {
  it('keeps a code in capitals, and hands it over once', () => {
    keepInvite('k7m-2qx');
    expect(pendingInvite()).toBe('K7M2QX');
    expect(pendingInvite()).toBe('K7M2QX');
    expect(takeInvite()).toBe('K7M2QX');
    expect(takeInvite()).toBeNull();
  });

  it('never keeps a code that cannot be one, and a bad one replaces a good one', () => {
    keepInvite('K7M2QX');
    keepInvite('K0O1IL');
    expect(pendingInvite()).toBeNull();
    keepInvite('K7M2Q');
    expect(pendingInvite()).toBeNull();
  });
});
