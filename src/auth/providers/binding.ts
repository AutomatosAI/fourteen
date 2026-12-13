// Binds the active provider into the one API client (D-ONE-CLIENT): the client takes its bearer from
// the provider's getToken, its one retry's token from getFreshToken, and its onAuthExpired (a 401
// that ends the session) notifies the same signal the provider's onExpired listens on. The shell
// spreads clientAuth into createApiClient's options, with isCurrent from currentSession.

import type { ApiClientOptions } from '../../api/client';
import { createExpirySignal, type ExpirySignal } from './expiry';
import type { AuthProvider } from './types';

export type ClientAuth = Required<
  Pick<ApiClientOptions, 'getToken' | 'getFreshToken' | 'onAuthExpired'>
>;

export type ProviderBinding = {
  readonly provider: AuthProvider;
  readonly clientAuth: ClientAuth;
};

/** Builds a provider over a fresh expiry signal and the client options bound to both. */
export function bindProvider(build: (expiry: ExpirySignal) => AuthProvider): ProviderBinding {
  const expiry = createExpirySignal();
  const provider = build(expiry);
  return Object.freeze({
    provider,
    clientAuth: Object.freeze({
      getToken: () => provider.getToken(),
      getFreshToken: () => provider.getFreshToken(),
      onAuthExpired: expiry.notify,
    }),
  });
}
