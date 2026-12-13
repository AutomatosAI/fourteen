// The thin-route audit's allowed list (thin-routes.test.ts, rule 4.4): the route files under app/
// that cannot be thin, each with its reason. A listed file that is gone, or that is now thin,
// fails the audit. None: every route file only mounts its screen.

import { frozen } from './types';

/** Route files that cannot be thin, each with its reason. */
export const NOT_THIN: Readonly<Record<string, string>> = frozen({});
