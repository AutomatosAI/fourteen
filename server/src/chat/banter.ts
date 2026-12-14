// The banter level: how hard Auto teases the group. A group starts at `banter`; the owner changes it
// (PATCH /v1/groups/current). The words a model reads for each level are in chat/words.ts.

import { z } from 'zod';

export const BANTER_LEVELS = ['gentle', 'banter', 'merciless'] as const;
export type Banter = (typeof BANTER_LEVELS)[number];
export const DEFAULT_BANTER: Banter = 'banter';

export const banterSchema = z.enum(BANTER_LEVELS);
