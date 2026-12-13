import { describe, expect, it, vi } from 'vitest';

import { ApiError } from '../../api/errors';
import { CLERK_CLIENT_ITEM, STORAGE_KEY_ITEM } from '../../storage/secure-registry';
import { createClerkProvider, type ClerkSessionPort } from '../providers/clerk';
import { createExpirySignal } from '../providers/expiry';

/** The shape @clerk/shared's ClerkAPIResponseError carries: the FAPI status and its errors. */
function clerkApiError(status: number, longMessage: string) {
  return Object.assign(new Error(longMessage), {
    clerkError: true,
    status,
    errors: [{ code: 'resource_not_found', message: 'not found', longMessage }],
  });
}

/** Another key Clerk's token cache asked for, written through the key registry's index. */
const CLERK_INDEXED_ITEM = '__clerk_session_jwt';

/** ClerkRuntimeError when Clerk cannot be reached: a code, no status. */
function clerkOffline() {
  return Object.assign(new Error('Network request failed while offline'), {
    clerkRuntimeError: true,
    code: 'network_error',
  });
}

function providerWith(port: Partial<ClerkSessionPort> = {}) {
  const getToken = vi.fn<ClerkSessionPort['getToken']>(async () => 'clerk.session.jwt');
  const signOut = vi.fn<ClerkSessionPort['signOut']>(async () => undefined);
  // what the key registry lists: the store's key, Clerk's item and an item Clerk had indexed
  const keys = vi.fn(async () => [STORAGE_KEY_ITEM, CLERK_CLIENT_ITEM, CLERK_INDEXED_ITEM]);
  const remove = vi.fn(async (_key: string) => undefined);
  const expiry = createExpirySignal();
  const provider = createClerkProvider(
    { getToken: port.getToken ?? getToken, signOut: port.signOut ?? signOut },
    { expiry, secureKeys: { keys, remove } },
  );
  return { provider, getToken, signOut, remove, expiry };
}

async function failureOf(promise: Promise<unknown>): Promise<ApiError> {
  const error = await promise.then(
    () => null,
    (caught: unknown) => caught,
  );
  if (!(error instanceof ApiError)) throw new Error(`expected an ApiError, got ${String(error)}`);
  return error;
}

describe('the Clerk provider: the token', () => {
  it("is kind 'clerk'", () => {
    expect(providerWith().provider.kind).toBe('clerk');
  });

  // The template asked for a "mobile" JWT template only Automatos's server knows; Fourteen's
  // server verifies Clerk's default session token (src/auth/config.ts).
  it('asks Clerk for its default session token, with no template, each time', async () => {
    const { provider, getToken } = providerWith();
    expect(await provider.getToken()).toBe('clerk.session.jwt');
    await provider.getToken();
    expect(getToken).toHaveBeenCalledTimes(2);
    for (const call of getToken.mock.calls) expect(call).toEqual([]);
  });

  it('passes null through when signed out', async () => {
    const getToken = vi.fn(async () => null);
    expect(await providerWith({ getToken }).provider.getToken()).toBeNull();
  });

  it('a 404 from Clerk is a server error, and tells no expired listener', async () => {
    const getToken = vi.fn(async () => {
      throw clerkApiError(404, 'Not found');
    });
    const { provider } = providerWith({ getToken });
    const listener = vi.fn();
    provider.onExpired(listener);
    const error = await failureOf(provider.getToken());
    expect(error.kind).toBe('server');
    expect(listener).not.toHaveBeenCalled();
  });

  it('a 401 from Clerk is an auth error and tells the expired listeners', async () => {
    const getToken = vi.fn(async () => {
      throw clerkApiError(401, 'Unauthorized');
    });
    const { provider } = providerWith({ getToken });
    const listener = vi.fn();
    provider.onExpired(listener);
    const error = await failureOf(provider.getToken());
    expect(error.kind).toBe('auth');
    expect(error.code).toBeUndefined();
    expect(listener).toHaveBeenCalledTimes(1);
  });

  it('Clerk offline is a network error; another Clerk refusal is a server error', async () => {
    const offline = vi.fn(async () => {
      throw clerkOffline();
    });
    expect((await failureOf(providerWith({ getToken: offline }).provider.getToken())).kind).toBe(
      'network',
    );
    const refused = vi.fn(async () => {
      throw clerkApiError(429, 'Too many requests');
    });
    expect((await failureOf(providerWith({ getToken: refused }).provider.getToken())).kind).toBe(
      'server',
    );
  });

  it('passes an ApiError through as it is', async () => {
    const own = new ApiError('network');
    const getToken = vi.fn(async () => {
      throw own;
    });
    expect(await failureOf(providerWith({ getToken }).provider.getToken())).toBe(own);
  });
});

// The client's one retry after a 401 (src/api/reauth.ts) asks for a token past Clerk's cache.
describe('the Clerk provider: the fresh token', () => {
  it('asks Clerk for its default session token with skipCache, and no template', async () => {
    const { provider, getToken } = providerWith();
    expect(await provider.getFreshToken()).toBe('clerk.session.jwt');
    expect(getToken.mock.calls).toEqual([[{ skipCache: true }]]);
  });

  it('passes null through when signed out', async () => {
    const getToken = vi.fn(async () => null);
    expect(await providerWith({ getToken }).provider.getFreshToken()).toBeNull();
  });

  it('a 401 from Clerk is an auth error and tells the expired listeners; offline tells none', async () => {
    const refused = providerWith({
      getToken: vi.fn(async () => {
        throw clerkApiError(401, 'Unauthorized');
      }),
    });
    const told = vi.fn();
    refused.provider.onExpired(told);
    expect((await failureOf(refused.provider.getFreshToken())).kind).toBe('auth');
    expect(told).toHaveBeenCalledTimes(1);
    const offline = providerWith({
      getToken: vi.fn(async () => {
        throw clerkOffline();
      }),
    });
    const quiet = vi.fn();
    offline.provider.onExpired(quiet);
    expect((await failureOf(offline.provider.getFreshToken())).kind).toBe('network');
    expect(quiet).not.toHaveBeenCalled();
  });
});

describe('the Clerk provider: sign-out', () => {
  it("signs out of Clerk, then deletes the person's keychain items, never the store's key", async () => {
    const order: string[] = [];
    const { provider, signOut, remove } = providerWith();
    signOut.mockImplementation(async () => {
      order.push('clerk');
    });
    remove.mockImplementation(async (key: string) => {
      order.push(`remove:${key}`);
    });
    await provider.signOut();
    expect(order).toEqual(['clerk', `remove:${CLERK_CLIENT_ITEM}`, `remove:${CLERK_INDEXED_ITEM}`]);
  });

  it('keeps the keychain when Clerk could not sign out, and says why', async () => {
    const signOut = vi.fn(async () => {
      throw clerkOffline();
    });
    const { provider, remove } = providerWith({ signOut });
    expect((await failureOf(provider.signOut())).kind).toBe('network');
    expect(remove).not.toHaveBeenCalled();
  });

  it('reports a keychain item it could not delete, after trying every one', async () => {
    const { provider, remove } = providerWith();
    remove.mockImplementation(async (key: string) => {
      if (key === CLERK_CLIENT_ITEM) throw new Error('keychain delete failed');
    });
    await expect(provider.signOut()).rejects.toThrow('could not delete 1 keychain item(s)');
    expect(remove).toHaveBeenCalledWith(CLERK_INDEXED_ITEM);
  });
});
