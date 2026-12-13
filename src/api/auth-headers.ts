// The one header every signed-in call carries: `Authorization: Bearer <token>`, the Clerk session
// token of the person signed in on Fourteen's own Clerk application (src/auth), which Fourteen's
// server verifies. Signed out there is none. The template also sent X-Workspace-ID and handed the
// pair to native loads outside the client (headersFor); Fourteen's server has no workspace for the
// app to name, and the app loads nothing from it outside the client.

import { ApiError, isApiError } from './errors';

export const AUTHORIZATION_HEADER = 'Authorization';

export type TokenGetter = () => Promise<string | null>;
export type AuthHeaders = Readonly<Record<string, string>>;

/** Visible ASCII, no spaces: anything else (CR, LF) could split or forge a header. */
const HEADER_SAFE = /^[\x21-\x7E]+$/;

/** The provider's token; a getter that fails without an ApiError of its own is a network failure. */
export async function resolveToken(getToken: TokenGetter): Promise<string | null> {
  try {
    return await getToken();
  } catch (error) {
    throw isApiError(error) ? error : new ApiError('network', { cause: error });
  }
}

export function buildAuthHeaders(token: string | null): AuthHeaders {
  if (!token) return {};
  if (!HEADER_SAFE.test(token)) throw new ApiError('auth', { cause: new Error('unusable token') });
  return { [AUTHORIZATION_HEADER]: `Bearer ${token}` };
}
