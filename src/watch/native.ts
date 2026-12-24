// The iPhone's wire to the watch (wire.ts), and the only file that imports the library: Apple's
// WatchConnectivity through react-native-watch-connectivity (docs/native-modules.md, Apple Watch). What
// the library is known to do, and what is done about it here and in link.ts:
//
// - It opens the session when its module is made, and holds what arrives, in memory only, until each
//   event has a listener. So it is imported at the app's entry (index.ts), and every listener is put on
//   at once. A fact it has handed over and nobody kept is gone: link.ts names a fact as handled only
//   once it is kept, and the watch sends the others again.
// - It gives facts one or many at a time, sometimes twice and not always in order.
// - It always asks for a reply to a message, so `send` is a promise of one.
// - It has no way to stop a file, and it knows only the files of this launch.
// - An iPad has WatchConnectivity's class and no session: there is no wire.

import {
  getFileTransfers,
  getIsPaired,
  getIsWatchAppInstalled,
  getReachability,
  getReceivedApplicationContext,
  isSupported,
  sendMessage,
  startFileTransfer,
  updateApplicationContext,
  watchEvents,
} from 'react-native-watch-connectivity';

import { logger } from '../lib/logger';
import type { Pack } from './messages';
import { NO_WIRE, type Wire, type WireHeard } from './wire';

function listen(heard: WireHeard): void {
  watchEvents.on('message', (payload, reply) => heard.message(payload, reply));
  watchEvents.on('user-info', heard.facts);
  watchEvents.on('application-context', heard.context);
  watchEvents.on('file', ({ uri, endTime, error }) => {
    if (endTime !== null || error !== null) heard.file({ uri, arrived: error === null });
  });
  watchEvents.on('installed', () => heard.changed('watch'));
  watchEvents.on('paired', () => heard.changed('watch'));
  watchEvents.on('session-did-deactivate', () => heard.changed('watch'));
  watchEvents.on('reachability', () => heard.changed('near'));
  watchEvents.on('activation-error', ({ error }) =>
    logger.warn('[watch] the session did not open', error.name),
  );
}

const ready = async () => (await getIsPaired()) && (await getIsWatchAppInstalled());

const filesGoing = async () =>
  Object.values(await getFileTransfers())
    .filter((file) => file.endTime === null)
    .map((file) => file.uri);

const IPHONE: Wire = Object.freeze({
  works: () => true,
  ready,
  near: getReachability,
  putContext: (payload: Pack) => updateApplicationContext({ ...payload }),
  contextHeard: () => getReceivedApplicationContext(),
  send: (payload: Pack) =>
    new Promise<unknown>((answered, failed) => {
      sendMessage({ ...payload }, answered, failed);
    }),
  sendFile: async (uri: string) => {
    await startFileTransfer(uri);
  },
  filesGoing,
  listen,
});

export const watchWire = (): Wire => (isSupported() ? IPHONE : NO_WIRE);
