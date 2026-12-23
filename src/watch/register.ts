// The link opened at the app's entry (index.ts imports this file for what it does): the library opens
// Apple's session when it is first imported and holds in memory what arrives until somebody listens,
// so it is imported here and not on a screen, which iOS may never draw when a message starts the app in
// the background. Nothing listens, and the encrypted store is not opened, until this launch's
// reinstall check is done (src/session/install-gate.ts), as for every screen. On Android, and where
// there is no WatchConnectivity, nothing at all is done.

import { installGate } from '../session/install-gate';
import { appWatchLink } from './app-link';
import { watchWire } from './native';

if (watchWire().works()) {
  void installGate.ready().then(() => appWatchLink().start());
}
