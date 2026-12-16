// The live chat (PRD-003 US-307; docs/api.md, GET /v1/groups/current/chat/live): this process's
// streams (hub.ts), the one LISTEN connection that feeds them (listener.ts), and the statements
// they read and send (store.ts). main.ts makes one of each; the tests make the hub over PGlite.

import type { LiveHub } from './hub.js';
import type { LiveStore } from './store.js';

export type Live = Readonly<{ hub: LiveHub; store: LiveStore }>;

export { createHub, type HubTuning, type LiveHub, type Sink } from './hub.js';
export { createLiveStore, type LiveStore } from './store.js';
export { pgClientOf, pgListener, type Listener } from './listener.js';
