// The timeline's items as the app reads them (docs/api.md, GET /v1/groups/current/chat): a room
// message from Automatos, or one of the server's event lines. People are named by memberId and the
// display name the server holds now; a member who left keeps the last one they had. A person's id,
// an agent's id and the room's id never reach the app.

import type { CoreMessage } from '../automatos/index.js';
import type { PersonId } from '../people/ids.js';
import type { PhotoRef } from '../photos/store.js';
import type { AgentIds } from '../settings.js';
import { coachOfAgent, type Coach } from './coaches.js';
import { isAheadLine, type AheadType } from './ahead-data.js';
import { isSharedLine, type SharedType } from './shared-data.js';
import { isEveryDayLine, type EveryDayType } from './event-data.js';
import type { EventLine } from './events-store.js';
import type { RosterEntry } from './rooms-store.js';

export type MemberRef = Readonly<{ memberId: string; displayName: string; you: boolean }>;

export type Author =
  | Readonly<{ type: 'member'; memberId: string; displayName: string; you: boolean }>
  | Readonly<{ type: 'coach'; coach: Coach; ai: true }>;

export type Mention = Readonly<{ type: 'coach'; coach: Coach }> | Readonly<{ type: 'member'; memberId: string }>;

export type MessageItem = Readonly<{
  kind: 'message';
  id: string;
  author: Author | null;
  text: string | null;
  removed: boolean;
  failed: boolean;
  mentions: readonly Mention[];
  replyTo: string | null;
  /** The quoted message is by someone the reader blocked (chat/visible.ts). */
  replyHidden: boolean;
  /** The picture sent with it (photos/timeline.ts), or null. */
  photo: PhotoRef | null;
  /** A picture was sent with it and its photo has since been deleted. */
  photoGone: boolean;
  createdAt: string;
}>;

export type EventItem = Readonly<{
  kind: 'event';
  id: string;
  type: EventLine['type'];
  data: Readonly<Record<string, unknown>>;
  createdAt: string;
}>;

export type Item = MessageItem | EventItem;

/** The group's roster, as the items read it, for one viewer. */
export type Roster = Readonly<{
  member: (memberId: string | null) => MemberRef;
  memberOfPerson: (personId: string) => RosterEntry | null;
  agents: AgentIds;
}>;

const TURN_ERROR = 'turn_error';

/** `viewer` is the person reading (their own items say `you`), or null for no one (the round-up). */
export function rosterFor(entries: readonly RosterEntry[], viewer: PersonId | null, agents: AgentIds): Roster {
  const byMember = new Map(entries.map((entry) => [entry.memberId, entry]));
  // A person in the group twice (left and came back) is named by their current membership.
  const byPerson = new Map(
    [...entries].sort((a, b) => Number(a.current) - Number(b.current)).map((entry) => [entry.personId as string, entry]),
  );
  return {
    member: (memberId) => {
      const entry = memberId === null ? undefined : byMember.get(memberId);
      return { memberId: memberId ?? '', displayName: entry?.displayName ?? '', you: viewer !== null && entry?.personId === viewer };
    },
    memberOfPerson: (personId) => byPerson.get(personId) ?? null,
    agents,
  };
}

function authorOf(message: CoreMessage, roster: Roster): Author | null {
  if (message.author === null) return null;
  if (message.author.type === 'agent') {
    const coach = coachOfAgent(roster.agents, message.author.id);
    return coach === null ? null : { type: 'coach', coach, ai: true };
  }
  const entry = roster.memberOfPerson(message.author.id);
  return entry === null ? null : { type: 'member', ...roster.member(entry.memberId) };
}

function mentionsOf(message: CoreMessage, roster: Roster): Mention[] {
  return message.mentions.flatMap((ref): Mention[] => {
    if (ref.type === 'agent') {
      const coach = coachOfAgent(roster.agents, ref.id);
      return coach === null ? [] : [{ type: 'coach', coach }];
    }
    const entry = roster.memberOfPerson(ref.id);
    return entry === null ? [] : [{ type: 'member', memberId: entry.memberId }];
  });
}

/** A room message as an item, with its time already read as UTC. */
export function messageItemOf(message: CoreMessage, createdAt: string, roster: Roster): MessageItem {
  const removed = message.parts.some((part) => part.type === 'removed');
  const failed = message.source?.origin === TURN_ERROR;
  const text = message.parts.flatMap((part) => (part.type === 'text' ? [part.text] : [])).join('');
  return {
    kind: 'message',
    id: message.id,
    author: authorOf(message, roster),
    text: removed || failed ? null : text,
    removed,
    failed,
    mentions: mentionsOf(message, roster),
    replyTo: message.replyTo,
    replyHidden: false,
    // until photos/timeline.ts finds the photo, a picture part reads as gone
    photo: null,
    photoGone: message.parts.some((part) => part.type === 'picture'),
    createdAt,
  };
}

type EveryDayLine = Extract<EventLine, Readonly<{ type: EveryDayType }>>;

function everyDayView(line: EveryDayLine, roster: Roster): Readonly<Record<string, unknown>> {
  switch (line.type) {
    case 'book':
    case 'plan':
      return { member: roster.member(line.memberId), ...line.data };
    case 'challenge_set':
      return { kind: line.data.kind };
    case 'challenge_done':
      return { member: line.memberId === null ? null : roster.member(line.memberId), kind: line.data.kind };
  }
}

type RoundUpLine = Extract<EventLine, Readonly<{ type: 'round_up' }>>;

function roundUpView(line: RoundUpLine, roster: Roster): Readonly<Record<string, unknown>> {
  const { monday: _monday, ...week } = line.data.week;
  const people = line.data.people.map(({ memberId, ...row }) => ({ member: roster.member(memberId), ...row }));
  return { week, people, bars: line.data.bars };
}

type CheckInLine = Extract<EventLine, Readonly<{ type: 'check_in' }>>;

const checkInView = (line: CheckInLine, roster: Roster): Readonly<Record<string, unknown>> => ({
  member: roster.member(line.memberId),
  type: line.data.type,
  minutes: line.data.minutes,
  source: line.data.source,
  photo: line.data.photo ?? null,
});

/** A line of PRD-004: with its member when it is a member's. */
function aheadView(line: Extract<EventLine, Readonly<{ type: AheadType }>>, roster: Roster): Readonly<Record<string, unknown>> {
  if (line.type === 'week_planned' || line.type === 'big_night') return { member: roster.member(line.memberId), ...line.data };
  if (line.type === 'league_crown') return { week: line.data.week, teams: line.data.teams };
  return { ...line.data };
}

/** A line of PRD-009: who trained together, by name, or the member who shared the week's dinners. */
function sharedView(line: Extract<EventLine, Readonly<{ type: SharedType }>>, roster: Roster): Readonly<Record<string, unknown>> {
  if (line.type === 'dinners_shared') return { member: roster.member(line.memberId), week: line.data.week };
  return { title: line.data.title, people: line.data.people.map((memberId) => roster.member(memberId)) };
}

type FirstLine = Exclude<EventLine, Readonly<{ type: EveryDayType | AheadType | SharedType }>>;

function firstView(line: FirstLine, roster: Roster): Readonly<Record<string, unknown>> {
  switch (line.type) {
    case 'check_in':
      return checkInView(line, roster);
    case 'photo':
      return { member: roster.member(line.memberId), photo: line.data.photo, caption: line.data.caption };
    case 'pint':
    case 'joined':
    case 'left':
      return { member: roster.member(line.memberId) };
    case 'crown':
      return { week: line.data.week, holders: line.data.holders.map((memberId) => roster.member(memberId)) };
    case 'round_up':
      return roundUpView(line, roster);
    case 'season':
      return { startsOn: line.data.startsOn, endsOn: line.data.endsOn };
  }
}

function eventDataView(line: EventLine, roster: Roster): Readonly<Record<string, unknown>> {
  if (isEveryDayLine(line)) return everyDayView(line, roster);
  if (isSharedLine(line)) return sharedView(line, roster);
  return isAheadLine(line) ? aheadView(line, roster) : firstView(line, roster);
}

export function eventItemOf(line: EventLine, roster: Roster): EventItem {
  return { kind: 'event', id: line.id, type: line.type, data: eventDataView(line, roster), createdAt: line.createdAt.toISOString() };
}

/** Oldest first; on one instant, event lines before messages, then by id. */
export function byTime(a: Item, b: Item): number {
  if (a.createdAt !== b.createdAt) return a.createdAt < b.createdAt ? -1 : 1;
  if (a.kind !== b.kind) return a.kind === 'event' ? -1 : 1;
  if (a.id === b.id) return 0;
  return a.id < b.id ? -1 : 1;
}
