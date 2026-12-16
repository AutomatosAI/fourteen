// The live chat's listener for the tests (live/listener.ts's port): PGlite's own LISTEN on the two
// channels, each notification read as the server reads it (live/channel.ts) and handed on. No
// socket: PGlite is a Postgres in this process, so this holds the triggers' SQL and the hub
// together, never the pg driver's reconnect (that is listener.test.ts's, on a fake client).

import { LIVE_CHANNELS, noticeOf, type Notice } from '../../live/channel.js';
import type { TestDb } from './pglite-db.js';

export type Heard = Readonly<{ notices: Notice[]; raw: string[]; stop: () => Promise<void> }>;

/** Listens on both channels; `onNotice` (the hub's) gets each notice read. */
export async function listenOn(db: TestDb, onNotice: (notice: Notice) => void = () => undefined): Promise<Heard> {
  const notices: Notice[] = [];
  const raw: string[] = [];
  const stops = await Promise.all(
    LIVE_CHANNELS.map((channel) =>
      db.pglite.listen(channel, (payload) => {
        raw.push(`${channel} ${payload}`);
        const notice = noticeOf(channel, payload);
        if (notice === null) return;
        notices.push(notice);
        onNotice(notice);
      }),
    ),
  );
  return { notices, raw, stop: async () => void (await Promise.all(stops.map((stop) => stop()))) };
}
