// The signed-in gate's decision (gate.ts): loading while Clerk reads what it holds, the app once a
// person is signed in on Fourteen's own Clerk application, the sign-in screen otherwise, and the
// sign-in screen for a build with no server address. The template's discovery, workspace and
// consent steps are gone: launch makes no server call.

import { describe, expect, it } from 'vitest';

import { SERVER } from '../../api/__tests__/fake-transport';
import { accessView, type AccessInput } from '../gate';

const SIGNED_IN: AccessInput = {
  hosted: SERVER,
  isLoaded: true,
  isSignedIn: true,
  ownerId: 'user_1',
  sessionId: 'sess_1',
};

describe('accessView', () => {
  it('shows the app to a signed-in person, with the server, owner and session', () => {
    expect(accessView(SIGNED_IN)).toEqual({
      kind: 'signed_in',
      server: SERVER,
      ownerId: 'user_1',
      sessionId: 'sess_1',
    });
  });

  it('waits while Clerk has not read what it holds', () => {
    expect(accessView({ ...SIGNED_IN, isLoaded: false })).toEqual({ kind: 'loading' });
  });

  it('shows sign-in when no one is signed in', () => {
    const view = accessView({ ...SIGNED_IN, isSignedIn: false, ownerId: null, sessionId: null });
    expect(view).toEqual({ kind: 'signed_out' });
  });

  it.each([
    ['owner', { ownerId: null }],
    ['session', { sessionId: null }],
  ])('shows sign-in when Clerk says signed in but gives no %s', (_name, missing) => {
    expect(accessView({ ...SIGNED_IN, ...missing })).toEqual({ kind: 'signed_out' });
  });

  it('shows sign-in for a build with no server address, even before Clerk loads', () => {
    expect(accessView({ ...SIGNED_IN, hosted: null })).toEqual({ kind: 'signed_out' });
    expect(accessView({ ...SIGNED_IN, hosted: null, isLoaded: false })).toEqual({
      kind: 'signed_out',
    });
  });

  it('returns frozen views', () => {
    expect(Object.isFrozen(accessView(SIGNED_IN))).toBe(true);
    expect(Object.isFrozen(accessView({ ...SIGNED_IN, isLoaded: false }))).toBe(true);
  });
});
