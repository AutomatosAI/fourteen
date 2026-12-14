// A request body checked against its route's zod schema. A body that does not match (or is not
// JSON, so the parser left none) is 400 invalid_request; the answer and the log never repeat it.

import type { Request } from 'express';
import type { z } from 'zod';

import { invalidRequest } from './failure.js';

export function bodyOf<S extends z.ZodType>(schema: S, req: Request): z.output<S> {
  const parsed = schema.safeParse(req.body as unknown);
  if (!parsed.success) throw invalidRequest();
  return parsed.data;
}
