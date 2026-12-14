// The app's server route table (K4): every path the app calls on its own server (server/), as
// {method, path}. The app talks to that server only, never to an Automatos address: the server
// holds the Automatos key and is the only thing that talks to Automatos. scripts/check-routes.ts
// reads every src/**/routes.ts and fails when a path is not under /v1/ or is also an Automatos
// route (src/core/route-manifest.json), and fails when a path is not one the server says it
// serves (server/route-manifest.json), so an Automatos path can never be put here. Features keep
// their own src/<feature>/routes.ts beside their screens (src/onboarding, src/group).

export type HttpMethod = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';

export type Route = {
  readonly method: HttpMethod;
  /** Server path; `{name}` segments are filled (URI-encoded) from the call's params. */
  readonly path: string;
};

export const routes = Object.freeze({
  /**
   * The person signed in, as the server knows them, for the Clerk user the bearer names: their
   * name, their consent and their group. The onboarding gate reads it before anything else
   * (src/onboarding/gate.ts); with POST /v1/consent it is the one call made before the person
   * agrees (docs/api.md).
   */
  me: { method: 'GET', path: '/v1/me' },
} as const satisfies Record<string, Route>);
