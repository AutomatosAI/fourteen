// The phone's push token (signed in; open before consent, so a phone can register at sign-in, but
// nothing is pushed to a person until they have agreed). docs/api.md, "Push".
//
// PUT    /v1/me/push-token   { token, platform }: 204. The token moves to this person; at most
//                            TOKENS_A_PERSON a person, the oldest going.
// DELETE /v1/me/push-token   { token }: 204, also when it was not the person's.
//
// Only an Expo push token is taken. The token is never logged.

import type { Request, Response } from 'express';
import { z } from 'zod';

import type { AppDeps } from '../deps.js';
import { clerkUserOf } from '../http/auth.js';
import { bodyOf } from '../http/body.js';
import { requestIdOf } from '../http/request-id.js';

type Deps = Pick<AppDeps, 'store' | 'push' | 'log' | 'now'>;

/** An Expo push token's shape (the migration holds the same rule). */
export const EXPO_TOKEN = /^Expo(nent)?PushToken\[[A-Za-z0-9_-]{1,200}\]$/;

const token = z.string().regex(EXPO_TOKEN);
const PutBody = z.strictObject({ token, platform: z.enum(['ios', 'android']) });
const DeleteBody = z.strictObject({ token });

export function putPushToken(deps: Deps) {
  return async (req: Request, res: Response): Promise<void> => {
    const body = bodyOf(PutBody, req);
    const { person } = await deps.store.findOrCreatePerson(clerkUserOf(res));
    await deps.push.store.putToken(person.id, body.token, body.platform, deps.now());
    deps.log.info('push_token.set', { person: person.id, kind: body.platform, requestId: requestIdOf(res) });
    res.status(204).end();
  };
}

export function deletePushToken(deps: Deps) {
  return async (req: Request, res: Response): Promise<void> => {
    const body = bodyOf(DeleteBody, req);
    const person = await deps.store.personForClerkUser(clerkUserOf(res));
    if (person !== null) await deps.push.store.deleteToken(person.id, body.token);
    deps.log.info('push_token.deleted', { requestId: requestIdOf(res) });
    res.status(204).end();
  };
}
