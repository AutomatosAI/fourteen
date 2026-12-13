// The server the app talks to: the build's one server, Fourteen's own (server/), from
// EXPO_PUBLIC_SERVER_URL. The app calls nothing else: the server holds the Automatos key and is the
// only thing that talks to Automatos. The source is always 'hosted', kept so a later server kind is
// a new member of the union, not a new shape. The template also had 'own', a self-hosted Automatos
// server chosen by address or pairing, and a Studio address for links out; Fourteen has neither.
// Whoever builds a Server, the client made over it holds its address to the one http rule
// (src/lib/host-text.ts isServerOrigin) that the build's address asks as well.

import { env, type Env } from '../lib/env';
import { withoutTrailingSlash } from './url';

export type ServerSource = 'hosted';

export type Server = {
  /** The server's base URL; every route (routes.ts) is under it. */
  readonly apiUrl: string;
  readonly source: ServerSource;
};

/** The server from build values; null when the build has no server address. */
export function hostedServerFrom(values: Pick<Env, 'serverUrl'>): Server | null {
  if (!values.serverUrl) return null;
  return Object.freeze({ apiUrl: withoutTrailingSlash(values.serverUrl), source: 'hosted' });
}

/** The build's server from env, or null when this build has none. */
export function builtInServer(): Server | null {
  return hostedServerFrom(env);
}
