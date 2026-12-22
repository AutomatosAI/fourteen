// Android has no Apple Watch: nothing is imported, nothing is sent and nothing is heard (wire.ts).

import { NO_WIRE, type Wire } from './wire';

export const watchWire = (): Wire => NO_WIRE;
