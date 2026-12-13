// The sign-in provider seam (D-AUTH-PROVIDER, PRD-001 §4.11): one file per provider behind this
// small interface. clerk.ts is the one sign-in Fourteen has (its own Clerk application). The
// template's paired-device provider and the discovery document that picked one went with pairing.

export const AUTH_MODES = ['clerk'] as const;
export type AuthMode = (typeof AUTH_MODES)[number];

export type ExpiredListener = () => void;

export interface AuthProvider {
  readonly kind: AuthMode;
  /** The bearer for the next call, or null when signed out; a failure is an ApiError. */
  getToken(): Promise<string | null>;
  /**
   * A token minted now, past the provider's cache (Fourteen's addition to the template's seam): the
   * client's one retry after a 401 (src/api/reauth.ts). null when signed out; a failure is an
   * ApiError.
   */
  getFreshToken(): Promise<string | null>;
  /** Ends the session and deletes what this phone holds for it. */
  signOut(): Promise<void>;
  /**
   * Called when the session is no longer accepted (a 401); returns the unsubscribe. The provider
   * only reports it: the shell's listener runs the one clearing (src/session/leave.ts) and goes
   * back to sign-in.
   */
  onExpired(listener: ExpiredListener): () => void;
}
