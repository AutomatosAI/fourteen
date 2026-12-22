// A post in the group chat (signed in, behind the consent gate, in a group). docs/api.md,
// "POST /v1/groups/current/chat/messages".
//
// With no coach mentioned no coach runs: 201 with the saved message. With a coach mentioned, the
// turn's limits apply (429, 409), and the answer is a stream: the person's message saved, then each
// mentioned coach's turn, then `end`. A mentioned coach is given, for that turn only, the group's
// facts in words with no figure (chat/facts.ts): never a person's memories, a private turn, a
// person's own targets or a number, and nothing read from Health Connect. Before anything is saved, Automatos's failure is 502 or 503;
// once `saved` is sent, the message is kept and a failure is an `e:` line, then `end`.
//
// The room is brought up to date first (chat/room-sync.ts), and made if the group has none. A post
// refused because the room is gone or out of step is retried once after the room is put right.
//
// Delete all never erases the person in Automatos while a post of theirs is in flight: a post with a
// coach holds the turn lease, one with none a mark of the request (many may run at once). Neither
// is taken once delete all has begun: 409 erase_in_progress (chat/turn-guard.ts).

import type { Request, Response } from 'express';

import { AutomatosError, refusedWith, type Posted, type RoomPost } from '../automatos/index.js';
import { utcOf } from '../automatos/shapes.js';
import { bodyOf } from '../http/body.js';
import { personOf } from '../http/consent-gate.js';
import { invalidRequest } from '../http/failure.js';
import { requestIdOf } from '../http/request-id.js';
import { errorKindOf } from '../logger.js';
import { inputForCoach } from '../scoring/index.js';
import { weekTableOf } from '../scoring/week-table.js';
import { anyLeftOut, audienceOf, inTableFor, linesForAutomatos } from '../chat/audience.js';
import { agentOf, coachOfAgent, hasCoach, type Coach } from '../chat/coaches.js';
import { CONTEXT_EVENT_LINES, roomContextOf } from '../chat/facts.js';
import { messageItemOf, type MessageItem } from '../chat/items.js';
import { logAutomatosFailure } from '../chat/private-turn.js';
import { relayRoom } from '../chat/relays.js';
import { announced } from '../live/announce.js';
import { madeRoomFor, recoverRoom, wantedOf } from '../chat/room-sync.js';
import { postBody, type MentionBody, type PostBody } from '../chat/schemas.js';
import { streamOut } from '../chat/stream-out.js';
import { failureOfAutomatos, leaseOrRefuse, markOrRefuse, refuseOverLimit } from '../chat/turn-guard.js';
import { quotedFor } from '../chat/visible.js';
import type { PersonId } from '../people/ids.js';
import { pushLater } from '../push/send.js';
import { pictureFailureOf } from '../photos/coach-picture.js';
import { roomPictureFor } from '../photos/room-picture.js';
import type { PhotoRef } from '../photos/rows.js';
import { inGroupOrRefuse, type ChatDeps, type InGroup } from './chat.js';
import { groupAskOf } from './which-group.js';
import { groupInputOf } from './today.js';
import { markLater } from '../usage/mark.js';

/** A coach still answering when the server stopped waiting is looked for this long by polls. */
export const WATCH_AFTER_TIMEOUT_MS = 5 * 60_000;

type CoreMention = RoomPost['mentions'][number];

/** The mentions as Automatos takes them; a member who is not a current member is 400. */
function coreMentionsOf(deps: ChatDeps, group: InGroup, mentions: readonly MentionBody[]): CoreMention[] {
  return mentions.map((mention): CoreMention => {
    if (mention.type === 'coach') return { type: 'agent', id: agentOf(deps.coaches, mention.coach) };
    const member = group.state.members.find((one) => one.memberId === mention.memberId);
    if (member === undefined) throw invalidRequest();
    return { type: 'end_user', id: member.personId };
  });
}

/** Lines read to find the last CONTEXT_EVENT_LINES a coach may be given, as some are left out. */
const CONTEXT_LINES_READ = CONTEXT_EVENT_LINES * 5;

/** The group's facts for a mentioned coach, with nothing that rests on Health Connect (chat/facts.ts). */
async function contextFor(deps: ChatDeps, group: InGroup, at: Date): Promise<string> {
  const input = await groupInputOf(deps, group.state, at);
  const forCoach = inputForCoach(input);
  const audience = await audienceOf(deps, group.state);
  const newest = await deps.chat.events.eventLinesOf(group.reader.groupId, { kind: 'newest', limit: CONTEXT_LINES_READ });
  const inBlock = await deps.safety.blocks.blockedPairsIn(group.state.id);
  const lines = linesForAutomatos([...newest].reverse(), audience, inBlock).slice(-CONTEXT_EVENT_LINES);
  const nameOf = (memberId: string | null): string => group.reader.roster.member(memberId).displayName;
  const inTable = inTableFor(audience);
  return roomContextOf(group.state.banter, weekTableOf(input, inTable), lines, nameOf, {
    ...(forCoach === input ? {} : { table: weekTableOf(forCoach, inTable) }),
    more: anyLeftOut(newest),
  });
}

/** Posts into the group's room, putting the room right and trying once more if it was refused. */
async function send(deps: ChatDeps, group: InGroup, post: RoomPost): Promise<Posted> {
  const { groupId, members } = group.reader;
  const roomId = await madeRoomFor(deps, { groupId, members, make: true });
  try {
    return await deps.automatos.postRoomMessage(roomId, post);
  } catch (error) {
    if (!refusedWith(error, 404) && !refusedWith(error, 409)) throw error;
    const again = await recoverRoom(deps, groupId, roomId, wantedOf(members, deps));
    return deps.automatos.postRoomMessage(again ?? (await madeRoomFor(deps, { groupId, members, make: true })), post);
  }
}

async function sendOrRefuse(deps: ChatDeps, group: InGroup, post: RoomPost, res: Response): Promise<Posted> {
  try {
    return await send(deps, group, post);
  } catch (error) {
    if (error instanceof AutomatosError) logAutomatosFailure(deps, 'room-post', error, requestIdOf(res));
    const pictureRefused = post.picture === undefined ? null : pictureFailureOf(error);
    if (pictureRefused !== null) throw pictureRefused;
    if (refusedWith(error, 400) || refusedWith(error, 422)) throw invalidRequest();
    throw failureOfAutomatos(error);
  }
}

/** Marks the room as written to; a failure here is logged, never the post's. */
async function changed(deps: ChatDeps, groupId: string, watchUntil: Date | null = null): Promise<void> {
  try {
    await (watchUntil === null ? deps.chat.rooms.changed(groupId) : deps.chat.rooms.watch(groupId, watchUntil));
  } catch (error) {
    deps.log.error('request.failed', { group: groupId, call: 'room-changed', kind: errorKindOf(error) });
  }
}

function savedItemOf(group: InGroup, messageId: string, body: PostBody, at: Date, photo: PhotoRef | null): MessageItem {
  return quotedFor(group.reader.view, {
    kind: 'message',
    id: messageId,
    author: { type: 'member', ...group.reader.roster.member(group.memberId) },
    text: body.text,
    removed: false,
    failed: false,
    mentions: body.mentions ?? [],
    replyTo: body.replyTo ?? null,
    replyHidden: false,
    photo,
    photoGone: false,
    createdAt: at.toISOString(),
  });
}

/** After the answer: which member wrote the message (for hiding a quote of it), and the pushes. */
async function afterPost(deps: ChatDeps, group: InGroup, messageId: string, mentioned: readonly PersonId[], at: Date): Promise<void> {
  const groupId = group.reader.groupId;
  try {
    await deps.safety.blocks.recordPost(messageId, groupId, group.memberId, at);
  } catch (error) {
    deps.log.error('request.failed', { group: groupId, call: 'room-post-record', kind: errorKindOf(error) });
  }
  pushLater(deps, { kind: 'post', groupId, by: group.reader.personId, mentioned, itemId: messageId });
}

/** After a coach's turn ends: the room is marked written to, and the group pushed about the reply. */
function onTurnEnd(deps: ChatDeps, group: InGroup) {
  return async (agentId: string | null, messageId: string | null): Promise<void> => {
    await changed(deps, group.reader.groupId);
    const coach = coachOfAgent(deps.coaches, agentId);
    if (coach === null || messageId === null) return;
    pushLater(deps, { kind: 'coach_reply', groupId: group.reader.groupId, coach, askedBy: group.reader.personId, itemId: messageId });
  };
}

type Answer = Readonly<{ posted: Posted; body: PostBody; mentioned: readonly PersonId[]; at: Date; photo?: PhotoRef | null }>;

async function answer(deps: ChatDeps, group: InGroup, sent: Answer, res: Response): Promise<void> {
  const { posted, body, at } = sent;
  const groupId = group.reader.groupId;
  await changed(deps, groupId);
  const fields = { group: groupId, person: group.reader.personId, requestId: requestIdOf(res) };
  if (posted.kind === 'saved') {
    deps.log.info('room.posted', fields);
    const read = messageItemOf(posted.message, utcOf(posted.message.createdAt) ?? at.toISOString(), group.reader.roster);
    const item = sent.photo == null ? read : { ...read, photo: sent.photo, photoGone: false };
    res.status(201).json({ item: quotedFor(group.reader.view, item) });
    await afterPost(deps, group, posted.message.id, sent.mentioned, at);
    return;
  }
  const out = streamOut(res);
  out.data('saved', { item: savedItemOf(group, posted.messageId, body, at, sent.photo ?? null) });
  await afterPost(deps, group, posted.messageId, sent.mentioned, at);
  const frames = announced(deps, groupId, posted.frames); // "Chef is answering…" for the group
  const relayed = await relayRoom(frames, out, { agents: deps.coaches, onTurnEnd: onTurnEnd(deps, group) });
  if (relayed.failure !== null) logAutomatosFailure(deps, 'room-turn', relayed.failure, requestIdOf(res));
  const watching = relayed.failure?.kind === 'timeout' ? new Date(deps.now().getTime() + WATCH_AFTER_TIMEOUT_MS) : null;
  await changed(deps, groupId, watching);
  deps.log.info('room.posted', { ...fields, count: relayed.errors.length });
  out.end({ itemId: posted.messageId });
}

type Plain = Readonly<{ post: RoomPost; body: PostBody; mentioned: readonly PersonId[]; at: Date }>;

/** A post with no coach, holding a mark of the request (not one at a time) that delete all waits for. */
async function plainPost(deps: ChatDeps, group: InGroup, plain: Plain, res: Response): Promise<void> {
  const personId = group.reader.personId;
  const token = await markOrRefuse(deps, personId, plain.at);
  try {
    const posted = await sendOrRefuse(deps, group, plain.post, res);
    await answer(deps, group, { posted, body: plain.body, mentioned: plain.mentioned, at: plain.at }, res);
  } finally {
    await deps.chat.coaches.unmarkRequest(personId, token);
  }
}

function coachesIn(body: PostBody): Coach[] {
  return (body.mentions ?? []).flatMap((mention) => (mention.type === 'coach' ? [mention.coach] : []));
}

export function postChatMessage(deps: ChatDeps) {
  return async (req: Request, res: Response): Promise<void> => {
    const body = bodyOf(postBody, req);
    const ask = groupAskOf(req);
    if (!coachesIn(body).every((coach) => hasCoach(deps.coaches, coach))) throw invalidRequest();
    const person = personOf(res);
    const group = await inGroupOrRefuse(deps, person, ask);
    const mentions = coreMentionsOf(deps, group, body.mentions ?? []);
    const at = deps.now();
    const withCoach = coachesIn(body).length > 0;
    const post = { personId: person.id, content: body.text, mentions, replyTo: body.replyTo ?? null, appContext: null };
    const mentioned = mentions.flatMap((mention) => (mention.type === 'end_user' ? [mention.id as PersonId] : []));
    if (!withCoach) {
      if (body.photoId !== undefined) throw invalidRequest(); // a photo with no coach is a photo line
      await plainPost(deps, group, { post, body, mentioned, at }, res);
      return;
    }
    await coachPost(deps, group, { post, body, mentioned, at }, res);
  };
}

/** A post with a coach mentioned: one turn at a time, the turns a day, and a picture when one goes. */
async function coachPost(deps: ChatDeps, group: InGroup, plain: Plain, res: Response): Promise<void> {
  const { body, at } = plain;
  const personId = group.reader.personId;
  const token = await leaseOrRefuse(deps, personId, 'turn', at);
  let claimed: string | null = null;
  let messageId: string | null = null;
  try {
    await refuseOverLimit(deps, personId, at);
    const ask = { personId, groupId: group.reader.groupId, memberId: group.memberId, photoId: body.photoId, alt: body.alt };
    const pictured = await roomPictureFor(deps, { ...ask, withCoach: true });
    claimed = pictured?.claimed ?? null;
    const post = { ...plain.post, appContext: await contextFor(deps, group, at), ...(pictured === null ? {} : { picture: pictured.picture }) };
    const posted = await sendOrRefuse(deps, group, post, res);
    messageId = posted.kind === 'saved' ? posted.message.id : posted.messageId;
    await deps.chat.coaches.countTurn(personId, at);
    markLater(deps, { personId, mark: 'usedCoach', at, groupIds: [group.reader.groupId] });
    await answer(deps, group, { ...plain, posted, photo: pictured?.shown ?? null }, res);
  } finally {
    if (claimed !== null) await deps.photos.store.settleMessage(claimed, messageId);
    await deps.chat.coaches.releaseLease(personId, 'turn', token);
  }
}
