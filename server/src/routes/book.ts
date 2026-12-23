// The book (signed in, behind the consent gate). docs/api.md, "The book".
//
// GET    /v1/book                 { mine, group }, newest first; `group` is [] with no group.
//
// `?group=` names the group (routes/which-group.ts): the group's book, the share and the copy are
// that group's; an item may be shared into several of the person's groups, each on its own.
// POST   /v1/book                 { content, by } → 201 { item }; 409 book_full at BOOK_MAX.
// DELETE /v1/book/{id}            the person's own item (and its line, when shared) → 204.
// PUT    /v1/book/{id}/share      shares the person's item with their group → 204; 404 no_group.
// DELETE /v1/book/{id}/share      takes it out: the one who added it, or the group's owner → 204.
// POST   /v1/book/{id}/copy       a copy of one in the group's book, as the person's own → 201 { item }.
//
// An item that is not the person's own or in their group's book as they see it is 404
// item_not_found. Content is checked with the same schema as a coach's draft (book/content.ts); one
// over its size is 400 invalid_request with words that say so. No title or word is logged: a line
// holds the person, the group and the kind.
//
// `by` is a claim the server checks: an item is kept as Trainer's or Chef's only when the server
// answered that coach's draft of the same content to the same person in the last day (a receipt:
// drafts/receipts.ts), or when the recipes and workouts library holds that content as the coach's
// (book/library-store.ts); as `app` only by the library. Otherwise, an edited one included, it is
// kept with `by` null; the claim is never refused. A copy keeps the `by` of the item it copies,
// which was checked so.

import type { Request, Response } from 'express';
import { z } from 'zod';

import { bookContent, isTooLong, type Content } from '../book/content.js';
import { WRITERS, type Writer } from '../book/store.js';
import { pictureFinder, type PictureDeps } from '../book/pictures-of.js';
import { groupBookFor, itemViewOf, mineViewOf, type BookDeps } from '../book/view.js';
import type { AppDeps } from '../deps.js';
import { personOf } from '../http/consent-gate.js';
import { bookFull, bookItemNotFound, contentTooLong, invalidRequest, ownerOnly } from '../http/failure.js';
import type { PersonId } from '../people/ids.js';
import { requestIdOf } from '../http/request-id.js';
import { membershipOrRefuse, mineOrRefuse } from './groups.js';
import { groupAskOf } from './which-group.js';

type Deps = BookDeps & PictureDeps & Pick<AppDeps, 'log'>;

const addBody = z.strictObject({
  content: bookContent,
  by: z
    .enum(WRITERS)
    .nullable()
    .optional()
    .transform((value) => value ?? null),
});

/** The body, or 400: in the size's own words when that is what is wrong. */
function addBodyOf(req: Request): z.output<typeof addBody> {
  const parsed = addBody.safeParse(req.body as unknown);
  if (parsed.success) return parsed.data;
  throw isTooLong(parsed.error) ? contentTooLong() : invalidRequest();
}

/** The writer kept: the one claimed when the server holds its receipt of that coach's draft of this
 * content for the person, or when the library holds this content as theirs; anything else is null. */
async function provenWriterOf(deps: Deps, personId: PersonId, content: Content, claimed: Writer | null, at: Date): Promise<Writer | null> {
  if (claimed === null) return null;
  if (claimed !== 'app' && (await deps.chat.receipts.holds(personId, claimed, content, at))) return claimed;
  return (await deps.chat.bookLibrary.holds(content, claimed)) ? claimed : null;
}

/** The item's id as the database writes it: its chat line holds it as text, compared letter by letter. */
function idOf(req: Request): string {
  const parsed = z.uuid().safeParse(req.params.id);
  if (!parsed.success) throw invalidRequest();
  return parsed.data.toLowerCase();
}

export function getBook(deps: Deps) {
  return async (req: Request, res: Response): Promise<void> => {
    const ask = groupAskOf(req);
    const person = personOf(res);
    const group = await groupBookFor(deps, person, ask);
    const mine = await deps.chat.book.mine(person.id, group?.reader.groupId ?? null);
    const roster = group?.reader.roster ?? null;
    const shared = group?.items ?? [];
    const pictures = await pictureFinder(deps, [...mine, ...shared].map((item) => item.content));
    res.status(200).json({
      mine: mine.map((item) => mineViewOf(item, roster, pictures)),
      group: shared.map((item) => itemViewOf(item, roster, pictures)),
    });
  };
}

export function postBook(deps: Deps) {
  return async (req: Request, res: Response): Promise<void> => {
    const body = addBodyOf(req);
    const person = personOf(res);
    const at = deps.now();
    const by = await provenWriterOf(deps, person.id, body.content, body.by, at);
    // Looked for before the write: a lookup that fails leaves nothing kept, so asking again keeps one.
    const pictures = await pictureFinder(deps, [body.content]);
    const item = await deps.chat.book.add(person.id, body.content, by, at);
    if (item === null) throw bookFull();
    deps.log.info('book.added', { person: person.id, kind: item.content.kind, requestId: requestIdOf(res) });
    res.status(201).json({ item: itemViewOf(item, null, pictures) });
  };
}

export function deleteBookItem(deps: Deps) {
  return async (req: Request, res: Response): Promise<void> => {
    const id = idOf(req);
    const person = personOf(res);
    await deps.chat.book.remove(person.id, id, deps.now());
    deps.log.info('book.deleted', { person: person.id, requestId: requestIdOf(res) });
    res.status(204).end();
  };
}

export function putBookShare(deps: Deps) {
  return async (req: Request, res: Response): Promise<void> => {
    const id = idOf(req);
    const ask = groupAskOf(req);
    const person = personOf(res);
    const { state, me } = await mineOrRefuse(deps, person, ask);
    const shared = await deps.chat.book.share({ id, personId: person.id, groupId: state.id, memberId: me.memberId, at: deps.now() });
    if (shared === 'not_found') throw bookItemNotFound();
    if (shared === 'shared') deps.log.info('book.shared', { person: person.id, group: state.id, requestId: requestIdOf(res) });
    res.status(204).end();
  };
}

export function deleteBookShare(deps: Deps) {
  return async (req: Request, res: Response): Promise<void> => {
    const id = idOf(req);
    const ask = groupAskOf(req);
    const person = personOf(res);
    const membership = await membershipOrRefuse(deps, person, ask);
    const item = await deps.chat.book.itemOf(id);
    if (item === null) throw bookItemNotFound();
    if (item.personId !== person.id) {
      const group = await groupBookFor(deps, person, { groupId: membership.groupId, write: false });
      if (!(group?.items ?? []).some((one) => one.id === id)) throw bookItemNotFound();
      if (membership.role !== 'owner') throw ownerOnly();
    }
    if (await deps.chat.book.unshare(id, membership.groupId, deps.now())) {
      deps.log.info('book.unshared', { person: person.id, group: membership.groupId, requestId: requestIdOf(res) });
    }
    res.status(204).end();
  };
}

export function postBookCopy(deps: Deps) {
  return async (req: Request, res: Response): Promise<void> => {
    const id = idOf(req);
    const ask = groupAskOf(req);
    const person = personOf(res);
    const membership = await membershipOrRefuse(deps, person, ask);
    const group = await groupBookFor(deps, person, { groupId: membership.groupId, write: false });
    const found = (group?.items ?? []).find((item) => item.id === id);
    if (found === undefined) throw bookItemNotFound();
    const pictures = await pictureFinder(deps, [found.content]);
    const copy = await deps.chat.book.add(person.id, found.content, found.by, deps.now());
    if (copy === null) throw bookFull();
    deps.log.info('book.copied', { person: person.id, kind: copy.content.kind, requestId: requestIdOf(res) });
    res.status(201).json({ item: itemViewOf(copy, null, pictures) });
  };
}
