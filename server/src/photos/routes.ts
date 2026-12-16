// The photo routes but the upload (upload.ts). docs/api.md, "Photos", has the shapes.
//
// GET    /v1/photos/{id}                    the picture, to the one who may see it (access.ts)
// DELETE /v1/photos/{id}                    its own person takes it back
// POST   /v1/groups/current/chat/photos     a photo line in the group's chat (again: the same line)
// PUT    /v1/check-ins/{date}/photo         the picture on the person's check-in for an open day
// DELETE /v1/check-ins/{date}/photo         takes it off
//
// A photo the caller may not see or use is one 404 photo_not_found, whatever the reason. No alt
// text, caption or byte is logged.

import type { Request, Response } from 'express';
import { z } from 'zod';

import type { AppDeps } from '../deps.js';
import { bodyOf } from '../http/body.js';
import { personOf } from '../http/consent-gate.js';
import { requestIdOf } from '../http/request-id.js';
import { eventItemOf } from '../chat/items.js';
import { seenAs } from '../chat/visible.js';
import { inGroupOrRefuse, type ChatDeps } from '../routes/chat.js';
import { contextOrRefuse, dateParamOf, refuseUnlessOpen } from '../routes/days.js';
import { groupAskOf } from '../routes/which-group.js';
import { mayRead } from './access.js';
import { checkInNotFound, photoNotFound } from './failures.js';
import { altSchema, captionSchema } from './words.js';

const PhotoId = z.uuid();
const ChatPhotoBody = z.strictObject({ photoId: PhotoId, caption: captionSchema, alt: altSchema });
const CheckInPhotoBody = z.strictObject({ photoId: PhotoId, alt: altSchema });

type Deps = Pick<AppDeps, 'photos' | 'groups' | 'safety' | 'days' | 'log' | 'now'>;

function idParamOf(req: Request): string {
  const parsed = PhotoId.safeParse(req.params.id);
  if (!parsed.success) throw photoNotFound();
  return parsed.data;
}

export function getPhoto(deps: Deps) {
  return async (req: Request, res: Response): Promise<void> => {
    const photo = await deps.photos.store.byId(idParamOf(req));
    if (photo === null || !(await mayRead(deps, personOf(res).id, photo))) throw photoNotFound();
    const bytes = await deps.photos.store.blobs.read(photo.id);
    if (bytes === null) throw photoNotFound();
    res.setHeader('Content-Type', 'image/jpeg');
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Content-Security-Policy', "default-src 'none'");
    res.setHeader('Content-Disposition', 'inline');
    res.status(200).end(bytes);
  };
}

export function deletePhoto(deps: Deps) {
  return async (req: Request, res: Response): Promise<void> => {
    const person = personOf(res);
    const photo = await deps.photos.store.byId(idParamOf(req));
    if (photo === null || photo.personId !== person.id) throw photoNotFound();
    await deps.photos.store.takeBack(photo.id, deps.now());
    deps.log.info('photo.deleted', { person: person.id, requestId: requestIdOf(res) });
    res.status(204).end();
  };
}

export function postChatPhoto(deps: ChatDeps & Pick<AppDeps, 'photos'>) {
  return async (req: Request, res: Response): Promise<void> => {
    const body = bodyOf(ChatPhotoBody, req);
    const ask = groupAskOf(req);
    const person = personOf(res);
    const group = await inGroupOrRefuse(deps, person, ask);
    const attach = {
      personId: person.id,
      groupId: group.reader.groupId,
      memberId: group.memberId,
      at: deps.now(),
    };
    const attached = await deps.photos.store.attachToChat({
      ...attach,
      photoId: body.photoId,
      alt: body.alt,
      caption: body.caption,
    });
    if (attached.kind !== 'attached' && attached.kind !== 'again') throw photoNotFound();
    const line = await deps.chat.events.lineById(group.reader.groupId, attached.value);
    if (line === null) throw photoNotFound();
    if (attached.kind === 'attached')
      deps.log.info('photo.attached', {
        person: person.id,
        kind: 'chat',
        requestId: requestIdOf(res),
      });
    res
      .status(attached.kind === 'attached' ? 201 : 200)
      .json({ item: eventItemOf(seenAs(group.reader.view, line) ?? line, group.reader.roster) });
  };
}

export function putCheckInPhoto(deps: Deps) {
  return async (req: Request, res: Response): Promise<void> => {
    const date = dateParamOf(req);
    const body = bodyOf(CheckInPhotoBody, req);
    const ask = groupAskOf(req);
    const person = personOf(res);
    const context = await contextOrRefuse(deps, person, ask);
    const at = deps.now();
    refuseUnlessOpen(context, date, at);
    const attach = { personId: person.id, groupId: context.groupId, memberId: context.memberId, at };
    const attached = await deps.photos.store.attachToCheckIn({
      ...attach,
      photoId: body.photoId,
      alt: body.alt,
      day: date,
    });
    if (attached.kind !== 'attached' && attached.kind !== 'again') {
      throw attached.kind === 'no_check_in' ? checkInNotFound() : photoNotFound();
    }
    if (attached.kind === 'attached')
      deps.log.info('photo.attached', {
        person: person.id,
        kind: 'check_in',
        requestId: requestIdOf(res),
      });
    res.status(200).json({ photo: attached.value });
  };
}

export function deleteCheckInPhoto(deps: Deps) {
  return async (req: Request, res: Response): Promise<void> => {
    const date = dateParamOf(req);
    const ask = groupAskOf(req);
    const person = personOf(res);
    const context = await contextOrRefuse(deps, person, ask);
    const at = deps.now();
    refuseUnlessOpen(context, date, at);
    await deps.photos.store.detachFromCheckIn({
      personId: person.id,
      groupId: context.groupId,
      memberId: context.memberId,
      at,
      day: date,
    });
    deps.log.info('photo.deleted', { person: person.id, requestId: requestIdOf(res) });
    res.status(204).end();
  };
}
