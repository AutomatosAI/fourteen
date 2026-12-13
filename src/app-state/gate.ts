// The signed-in gate's decision (PRD-001 §4.4, §4.5; D-PURE): what the (app) group shows. The build's
// one server and the Clerk session: loading while Clerk reads what it holds, the app once the person
// is signed in on Fourteen's own Clerk application, the sign-in screen otherwise (a build without a
// server address or a Clerk key has no way in: the sign-in screens say so). The template went on
// from here to the server's discovery document, the workspace bootstrap and the AI-provider consent
// step; Fourteen's server has no discovery or workspace, and nothing in the app talks to an AI yet,
// so launch makes no server call. app-state/AppGate wires it; no React here.

import type { Server } from '../api/server';

export type AccessInput = {
  /** The build's server; null when the build has no EXPO_PUBLIC_SERVER_URL. */
  readonly hosted: Server | null;
  /** false until Clerk has read what it holds. */
  readonly isLoaded: boolean;
  readonly isSignedIn: boolean;
  /** Whose session it is (Clerk's user id): the persisted cache's owner; null while signed out. */
  readonly ownerId: string | null;
  /** Which session it is (Clerk's session id); null while signed out. */
  readonly sessionId: string | null;
};

export type AccessView =
  | { readonly kind: 'loading' }
  /** No one signed in (or a build that cannot reach a server): the sign-in screen. */
  | { readonly kind: 'signed_out' }
  | {
      readonly kind: 'signed_in';
      readonly server: Server;
      readonly ownerId: string;
      readonly sessionId: string;
    };

const LOADING: AccessView = Object.freeze({ kind: 'loading' });
const SIGNED_OUT: AccessView = Object.freeze({ kind: 'signed_out' });

export function accessView(input: AccessInput): AccessView {
  if (input.hosted === null) return SIGNED_OUT;
  if (!input.isLoaded) return LOADING;
  if (!input.isSignedIn || input.ownerId === null || input.sessionId === null) return SIGNED_OUT;
  return Object.freeze({
    kind: 'signed_in',
    server: input.hosted,
    ownerId: input.ownerId,
    sessionId: input.sessionId,
  });
}
