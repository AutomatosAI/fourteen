// The shapes and bounds settings.ts checks against. Each pattern names a prefix only: no value here
// looks like a real key.

export const DEFAULT_PORT = 8080;
export const MAX_PORT = 65_535;
export const MAX_AUTHORIZED_PARTIES = 20;

/** An Automatos server key begins with this. */
export const SERVER_KEY_PREFIX = 'ak_srv_';
/** A Clerk secret key: `sk_live_` or `sk_test_`, then visible ASCII. */
export const CLERK_SECRET_KEY_SHAPE = /^sk_(?:live|test)_[\x21-\x7E]+$/;
/** Svix's signing secret, as Clerk shows it: `whsec_` and base64. */
export const WEBHOOK_SECRET_SHAPE = /^whsec_[A-Za-z0-9+/]{16,}={0,2}$/;
/** An agent's public id as Studio shows it: a UUID. */
export const AGENT_PUBLIC_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Automatos keeps an end user's memories at most this many days (core's RETENTION_MAX_DAYS). */
export const MAX_RETENTION_DAYS = 3650;

export const VISIBLE_ASCII = /^[\x21-\x7E]+$/;
export const WHOLE_NUMBER = /^[1-9][0-9]{0,5}$/;
