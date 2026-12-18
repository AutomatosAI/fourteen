// The nights a group was told of, as the server sends them (docs/api.md, Big nights). A kind this
// version does not know reads as "something else" (kinds.ts).

import { z } from 'zod';

import { SentKindSchema } from './kinds';

const ToldNightSchema = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  kind: SentKindSchema,
  groupId: z.string().min(1),
});
export type ToldNight = Readonly<z.infer<typeof ToldNightSchema>>;

export const ToldNightsSchema = z.object({ nights: z.array(ToldNightSchema) });
