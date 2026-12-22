// Android has no Apple Watch: a workout started there starts nothing else (watch-start.ts).

import type { startOnWatch as OnIPhone } from './watch-start';

export const startOnWatch: typeof OnIPhone = async () => false;
