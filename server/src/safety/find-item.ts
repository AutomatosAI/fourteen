// The item a group report names (docs/api.md, "Report"): one of the group's event lines the reader
// may see, or a message in the group's room, read as the reader reads it (Automatos answers only
// for a member of the room). The room is paged back at most REPORT_PAGES_READ pages of 100: an item
// older than that is not found. What is kept: the item's kind, its id, its author (the person, or
// the coach) and its words as they stood. An event line keeps no words: the app writes them.

import { z } from 'zod';

import { AutomatosError, isBusy, refusedWith, type CoreMessage } from '../automatos/index.js';
import { coachOfAgent } from '../chat/coaches.js';
import type { EventLine } from '../chat/events-store.js';
import { logAutomatosFailure } from '../chat/private-turn.js';
import type { Reader } from '../chat/timeline.js';
import { hidesLine } from '../chat/visible.js';
import type { AppDeps } from '../deps.js';
import { automatosBusy, reportUnavailable } from '../http/failure.js';
import type { NewReport } from './reports-store.js';

export type ItemDeps = Pick<AppDeps, 'automatos' | 'chat' | 'coaches' | 'groups' | 'days' | 'log' | 'now' | 'tuning' | 'safety' | 'push' | 'later'>;

export type Found = Pick<NewReport, 'target' | 'targetId' | 'authorPersonId' | 'authorCoach' | 'words'>;

export const REPORT_PAGES_READ = 5;
const PAGE = 100;

async function lineFound(deps: ItemDeps, reader: Reader, line: EventLine): Promise<Found | null> {
  if (hidesLine(reader.view, line)) return null;
  const roster = await deps.chat.rooms.rosterOf(reader.groupId);
  const author = roster.find((entry) => entry.memberId === line.memberId)?.personId ?? null;
  return { target: 'event', targetId: line.id, authorPersonId: author, authorCoach: null, words: null };
}

function messageFound(deps: ItemDeps, message: CoreMessage): Found {
  const removed = message.parts.some((part) => part.type === 'removed');
  const words = message.parts.flatMap((part) => (part.type === 'text' ? [part.text] : [])).join('');
  const author = message.author;
  return {
    target: 'message',
    targetId: message.id,
    authorPersonId: author?.type === 'end_user' ? author.id : null,
    authorCoach: author?.type === 'agent' ? coachOfAgent(deps.coaches, author.id) : null,
    words: removed ? null : words,
  };
}

async function messageIn(deps: ItemDeps, reader: Reader, roomId: string, itemId: string): Promise<CoreMessage | null> {
  let before: string | null = null;
  for (let page = 0; page < REPORT_PAGES_READ; page += 1) {
    const read = await deps.automatos.roomMessages({ roomId, personId: reader.personId, before, limit: PAGE });
    const found = read.messages.find((message) => message.id === itemId);
    if (found !== undefined) return found;
    if (!read.hasMore || read.nextBefore === null) return null;
    before = read.nextBefore;
  }
  return null;
}

async function eventLineOf(deps: ItemDeps, reader: Reader, itemId: string): Promise<EventLine | null> {
  return z.uuid().safeParse(itemId).success ? deps.chat.events.lineById(reader.groupId, itemId) : null;
}

/** The item, or null when the reader has no such item to report. */
export async function findItem(deps: ItemDeps, reader: Reader, itemId: string, requestId: string): Promise<Found | null> {
  const line = await eventLineOf(deps, reader, itemId);
  if (line !== null) return lineFound(deps, reader, line);
  const room = await deps.chat.rooms.roomOf(reader.groupId);
  if (room === null || room.roomId === null) return null;
  try {
    const message = await messageIn(deps, reader, room.roomId, itemId);
    return message === null ? null : messageFound(deps, message);
  } catch (error) {
    return notFoundOrThrow(deps, error, requestId);
  }
}

/** A refusal of the read as not found is no item; any other failure of Automatos is thrown as the app's. */
function notFoundOrThrow(deps: ItemDeps, error: unknown, requestId: string): null {
  if (!(error instanceof AutomatosError)) throw error;
  logAutomatosFailure(deps, 'report-find', error, requestId);
  if (refusedWith(error, 404)) return null;
  throw isBusy(error) ? automatosBusy(error.retryAfterSeconds ?? 1) : reportUnavailable();
}
