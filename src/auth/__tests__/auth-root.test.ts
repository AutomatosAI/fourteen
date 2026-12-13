// The sign-in root (AuthRoot.tsx): one server and one sign-in, Fourteen's own Clerk application.
// AuthRoot is rendered with react-dom's server renderer over mocked native modules. A build that
// can sign in mounts ClerkProvider and its session; a build without a server address or a Clerk key
// mounts no ClerkProvider and calls no Clerk hook, so nothing asks Clerk's Frontend API anything,
// and its sign-in screens say sign-in is not set up. The template's paired-phone session for a
// self-hosted server went with pairing.

import { createRequire } from 'node:module';
import * as React from 'react';
import { createElement, type ReactElement, type ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const clerk = vi.hoisted(() => ({
  providers: 0,
  hooks: 0,
  props: null as Record<string, unknown> | null,
  auth: {
    isLoaded: true,
    isSignedIn: false as boolean | undefined,
    userId: null as string | null,
    sessionId: null as string | null,
  },
}));
const shell = vi.hoisted(() => ({
  segments: [] as string[],
  env: { clerkPublishableKey: '', serverUrl: '' },
}));

vi.mock('@clerk/expo', () => ({
  ClerkProvider: ({ children, ...props }: { readonly children: ReactNode }) => {
    clerk.providers += 1;
    clerk.props = props;
    return children;
  },
  useAuth: () => {
    clerk.hooks += 1;
    return { getToken: async () => null, signOut: async () => undefined, ...clerk.auth };
  },
}));
vi.mock('@clerk/expo-passkeys', () => ({ passkeys: { kind: 'passkeys' } }));
vi.mock('expo-router', () => ({ useSegments: () => shell.segments }));
vi.mock('lucide-react-native/icons/key-round', () => ({ default: () => null }));
// the caption draws through react-native, which node cannot load: a marker stands in for it
vi.mock('../../brand/PoweredBy', () => ({ PoweredBy: () => '[PoweredBy]' }));
vi.mock('../../ui', () => ({
  Screen: ({ children }: { readonly children: ReactNode }) => children,
  EmptyState: ({ title }: { title: string }) => title,
}));
vi.mock('../../lib/env', async (original) => ({
  ...(await original<typeof import('../../lib/env')>()),
  env: shell.env,
}));
vi.mock('../../lib/secure-store', () => ({
  secureKeys: {
    get: async () => null,
    set: async () => undefined,
    remove: async () => undefined,
    keys: async () => [],
    wipe: async () => undefined,
  },
}));

const { AuthRoot, useAuthSession } = await import('../AuthRoot');
const { AUTH_COPY } = await import('../strings');

// vitest compiles the .tsx with the classic JSX runtime (tsconfig's jsx: react-native), which reads
// a global React; Metro's preset does not need one
vi.stubGlobal('React', React);

// react-dom ships no types here (@types/react-dom is not a dependency): typed at the one call used
const { renderToStaticMarkup } = createRequire(import.meta.url)('react-dom/server') as {
  readonly renderToStaticMarkup: (element: ReactElement) => string;
};

const CONFIGURED = { serverUrl: 'https://api.example.test', clerkPublishableKey: 'pk_test_abc' };

/** What the screens under the root see of the session. */
function SessionProbe() {
  const { provider, isLoaded, isSignedIn, ownerId, sessionId } = useAuthSession();
  return `${provider.kind}|loaded=${isLoaded}|signedIn=${isSignedIn}|owner=${ownerId ?? ''}|session=${sessionId ?? ''}`;
}

/** The rendered text, with the renderer's HTML escapes read back. */
function renderTree(): string {
  const markup = renderToStaticMarkup(createElement(AuthRoot, null, createElement(SessionProbe)));
  return markup.replaceAll('&#x27;', "'").replaceAll('&quot;', '"').replaceAll('&amp;', '&');
}

beforeEach(() => {
  clerk.providers = 0;
  clerk.hooks = 0;
  clerk.props = null;
  Object.assign(clerk.auth, { isLoaded: true, isSignedIn: false, userId: null, sessionId: null });
  shell.segments = [];
  Object.assign(shell.env, { serverUrl: '', clerkPublishableKey: '' });
});

describe('AuthRoot in a build that can sign in', () => {
  it('mounts ClerkProvider with the build key, passkeys and telemetry off, and its session', () => {
    Object.assign(shell.env, CONFIGURED);
    expect(renderTree()).toBe('clerk|loaded=true|signedIn=false|owner=|session=');
    expect(clerk.providers).toBe(1);
    expect(clerk.hooks).toBe(1);
    expect(clerk.props).toMatchObject({
      publishableKey: CONFIGURED.clerkPublishableKey,
      telemetry: false,
      __experimental_passkeys: { kind: 'passkeys' },
    });
    expect(clerk.props).toHaveProperty('tokenCache');
  });

  it("hands the screens Clerk's user and session ids once signed in", () => {
    Object.assign(shell.env, CONFIGURED);
    Object.assign(clerk.auth, { isSignedIn: true, userId: 'user_1', sessionId: 'sess_1' });
    expect(renderTree()).toBe('clerk|loaded=true|signedIn=true|owner=user_1|session=sess_1');
  });

  it('says signed out while Clerk has not answered whether anyone is', () => {
    Object.assign(shell.env, CONFIGURED);
    Object.assign(clerk.auth, { isLoaded: false, isSignedIn: undefined });
    expect(renderTree()).toBe('clerk|loaded=false|signedIn=false|owner=|session=');
  });
});

describe('AuthRoot in a build that cannot sign in', () => {
  it.each([
    ['no Clerk key', { serverUrl: CONFIGURED.serverUrl }],
    ['no server address', { clerkPublishableKey: CONFIGURED.clerkPublishableKey }],
  ])('with %s, signs no one in and never starts Clerk', (_label, values) => {
    Object.assign(shell.env, values);
    expect(renderTree()).toBe('clerk|loaded=true|signedIn=false|owner=|session=');
    expect(clerk.providers + clerk.hooks).toBe(0);
  });

  it('blocks the sign-in screens only, in its own words (KC2), with the Powered by caption', () => {
    shell.segments = ['(auth)', 'sign-in'];
    expect(renderTree()).toBe(`${AUTH_COPY.notConfiguredTitle}[PoweredBy]`);
    expect(clerk.providers + clerk.hooks).toBe(0);
  });
});

describe('useAuthSession', () => {
  it('refuses to run outside AuthRoot', () => {
    expect(() => renderToStaticMarkup(createElement(SessionProbe))).toThrow(
      'useAuthSession must be used within AuthRoot',
    );
  });
});
