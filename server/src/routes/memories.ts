// What Auto knows: the person's memories in Automatos (signed in, behind the consent gate).
// docs/api.md, "What Auto knows".
//
// GET    /v1/memories        newest first, at most 200.
// DELETE /v1/memories/{id}   forgets one; 204 also when it was already gone.
// DELETE /v1/memories        forgets every one, one by one (Automatos has no single call for it
//                            short of erasing the person): 204 when none is left. One at a time for
//                            a person (409 forget_in_progress). What was forgotten stays forgotten
//                            when a later one fails (502), and the same call finishes the rest.
//
// A memory's words are never logged.

import type { Request, Response } from 'express';

import { AutomatosError, type CoreMemory } from '../automatos/index.js';
import type { AppDeps } from '../deps.js';
import { personOf } from '../http/consent-gate.js';
import { invalidRequest } from '../http/failure.js';
import { requestIdOf } from '../http/request-id.js';
import type { PersonId } from '../people/ids.js';
import { logAutomatosFailure } from '../chat/private-turn.js';
import { memoryIdSchema } from '../chat/schemas.js';
import { failureOfAutomatos, leaseOrRefuse } from '../chat/turn-guard.js';

type Deps = Pick<AppDeps, 'automatos' | 'chat' | 'log' | 'now' | 'tuning'>;

/** Forgetting every memory reads the list again at most this many times. */
export const FORGET_ALL_ROUNDS = 5;

async function asking<T>(deps: Deps, res: Response, call: string, work: () => Promise<T>): Promise<T> {
  try {
    return await work();
  } catch (error) {
    if (error instanceof AutomatosError) logAutomatosFailure(deps, call, error, requestIdOf(res));
    throw failureOfAutomatos(error);
  }
}

const newestFirst = (a: CoreMemory, b: CoreMemory): number => (a.createdAt === b.createdAt ? 0 : a.createdAt < b.createdAt ? 1 : -1);

export function getMemories(deps: Deps) {
  return async (_req: Request, res: Response): Promise<void> => {
    const person = personOf(res);
    const memories = await asking(deps, res, 'memories', () => deps.automatos.listMemories(person.id));
    const shown = memories.filter((memory) => memoryIdSchema.safeParse(memory.id).success).sort(newestFirst);
    deps.log.info('memories.listed', { person: person.id, count: shown.length, requestId: requestIdOf(res) });
    res.status(200).json({ memories: shown.map(({ id, content, createdAt }) => ({ id, text: content, createdAt })) });
  };
}

export function deleteMemory(deps: Deps) {
  return async (req: Request, res: Response): Promise<void> => {
    const id = memoryIdSchema.safeParse(req.params.id);
    if (!id.success) throw invalidRequest();
    const person = personOf(res);
    await asking(deps, res, 'forget', () => deps.automatos.forgetMemory(person.id, id.data));
    deps.log.info('memory.forgotten', { person: person.id, requestId: requestIdOf(res) });
    res.status(204).end();
  };
}

/** Forgets every memory: the number forgotten, or an AutomatosError part way. */
async function forgetAll(deps: Deps, personId: PersonId): Promise<number> {
  let forgotten = 0;
  for (let round = 0; round < FORGET_ALL_ROUNDS; round += 1) {
    const memories = await deps.automatos.listMemories(personId);
    if (memories.length === 0) return forgotten;
    for (const memory of memories) {
      await deps.automatos.forgetMemory(personId, memory.id);
      forgotten += 1;
    }
  }
  const left = await deps.automatos.listMemories(personId);
  if (left.length > 0) throw new AutomatosError('unreadable', 200, 0);
  return forgotten;
}

export function deleteMemories(deps: Deps) {
  return async (_req: Request, res: Response): Promise<void> => {
    const person = personOf(res);
    const token = await leaseOrRefuse(deps, person.id, 'forget', deps.now());
    try {
      const count = await asking(deps, res, 'forget-all', () => forgetAll(deps, person.id));
      deps.log.info('memories.forgotten', { person: person.id, count, requestId: requestIdOf(res) });
      res.status(204).end();
    } finally {
      await deps.chat.coaches.releaseLease(person.id, 'forget', token);
    }
  };
}
