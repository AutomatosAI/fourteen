// Marks what a person did this week, once the route it rides on has done its work: it never holds up
// an answer, and a failure is logged by its class only and dropped (later.ts). docs/api.md, "The
// weekly counts", has the four marks and where each is set.

import type { AppDeps } from '../deps.js';
import type { Marking } from './marks-store.js';

export type MarkDeps = Pick<AppDeps, 'usage' | 'later'>;

export function markLater(deps: MarkDeps, marking: Marking): void {
  deps.later.run('usage-mark', () => deps.usage.marks.mark(marking));
}
