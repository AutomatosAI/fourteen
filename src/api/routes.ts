// The app's server route table (K4): every path the app calls on its own server (server/), as
// {method, path}. The app talks to that server only, never to an Automatos address: the server
// holds the Automatos key and is the only thing that talks to Automatos. scripts/check-routes.ts
// reads every src/**/routes.ts and fails when a path is not under /v1/ or is also an Automatos
// route (src/core/route-manifest.json), so an Automatos path can never be put here. Feature waves
// keep their own src/<feature>/routes.ts beside their screens.

export type HttpMethod = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';

export type Route = {
  readonly method: HttpMethod;
  /** Server path; `{name}` segments are filled (URI-encoded) from the call's params. */
  readonly path: string;
};

export const routes = Object.freeze({
  /**
   * The person signed in, as the server knows them, for the Clerk user the bearer names
   * (server/src/app.ts). The app reads it from the first story that shows the person.
   */
  me: { method: 'GET', path: '/v1/me' },
} as const satisfies Record<string, Route>);
