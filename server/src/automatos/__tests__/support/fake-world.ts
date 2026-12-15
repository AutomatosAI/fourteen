// Automatos core as the tests see it, behind the fake fetch: the routes this server calls, answered
// as core's product rooms API page, its chat route and its memory routes describe them, with the
// state they keep (end users' consent and memories, rooms, their members and messages, agent posts).
// No network. A test reads and changes `world` to set up a case or check what was sent.
//
// Streams carry frames the server must drop (reasoning, a tool call, usage, a finish) beside the
// ones it relays, so every test of a stream proves the drop.

import { json, type RecordedCall, type Responder } from './fake-http.js';

export type WorldMember = { type: 'end_user' | 'agent'; id: string; name: string | null };
export type WorldMessage = {
  id: string;
  role: string;
  author: { type: 'end_user' | 'agent'; id: string; name: string | null } | null;
  mentions: { type: 'end_user' | 'agent'; id: string }[];
  replyTo: string | null;
  parts: ({ type: 'text'; text: string } | { type: 'removed' } | { type: 'picture' })[];
  source: { origin: string } | null;
  createdAt: string;
};
export type WorldRoom = { id: string; title: string; members: WorldMember[]; messages: WorldMessage[] };
export type WorldMemory = { id: string; content: string; created_at: string };

export type World = {
  consented: Set<string>;
  memories: Map<string, WorldMemory[]>;
  rooms: Map<string, WorldRoom>;
  agentPosts: Map<string, WorldMessage>;
  /** The lines of POST /api/chat's stream, for a call. */
  chatLines: (call: RecordedCall) => string[];
  /** The words of an agent's reply in a room. */
  replyText: (agentId: string) => string;
  /** The counter behind the ids and times the world makes. */
  ids: number;
  /** End users erased (DELETE /api/memory/end-users/{id}), in order. */
  erased: string[];
  /** Reports taken (POST /api/v1/reports), by their body. */
  reports: { body: Record<string, unknown>; id: string }[];
  /** The private replies a report may name, by end user (the chat-id frame's messageId). */
  replies: Map<string, string[]>;
};

export const DROPPED_LINES = [
  'g:"thinking about the knee"',
  '9:{"toolCallId":"call-1","toolName":"workspace_search","args":{"q":"knee"}}',
  'a:{"toolCallId":"call-1","result":"internal"}',
  'd:{"type":"usage","data":{"promptTokens":12,"completionTokens":34}}',
  'd:{"type":"memory","data":{"saved":true}}',
  'f:{"messageId":"internal-1"}',
  'e2:{"finishReason":"stop"}',
];

const TIME_BASE = Date.parse('2027-01-17T09:00:00.000Z');

function nextId(world: World, prefix: string): string {
  world.ids += 1;
  return `${prefix}-${String(world.ids).padStart(8, '0')}-0000-4000-8000-000000000000`.slice(0, 36);
}

function nextTime(world: World): string {
  return new Date(TIME_BASE + world.ids * 1000).toISOString();
}

const keyOf = (name: string): string => name.normalize('NFC').toLowerCase().toUpperCase().toLowerCase().normalize('NFC');

export function streamOf(lines: readonly string[], headers: Record<string, string> = {}): Response {
  return new Response(`${lines.join('\n')}\n`, { status: 200, headers: { 'content-type': 'text/plain; charset=utf-8', ...headers } });
}

/** A UUID the world makes for a private reply. */
function replyId(world: World): string {
  world.ids += 1;
  return `00000000-0000-4000-8000-${String(world.ids).padStart(12, '0')}`;
}

function defaultChat(world: World): (call: RecordedCall) => string[] {
  return (call) => {
    const body = call.body as { id?: string; endUserId: string };
    const messageId = replyId(world);
    world.replies.set(body.endUserId, [...(world.replies.get(body.endUserId) ?? []), messageId]);
    return [
      `d:${JSON.stringify({ type: 'chat-id', chatId: body.id ?? nextId(world, 'chat'), messageId })}`,
      ...DROPPED_LINES,
      '0:"Swim is fine, "',
      `d:${JSON.stringify({ type: 'narration', data: { text: 'Let me look that up.' } })}`,
      '0:"keep it easy."',
    ];
  };
}

export function newWorld(): World {
  const world: World = {
    consented: new Set(),
    memories: new Map(),
    rooms: new Map(),
    agentPosts: new Map(),
    chatLines: () => [],
    replyText: () => 'Saturday is a long, easy run.',
    ids: 0,
    erased: [],
    reports: [],
    replies: new Map(),
  };
  world.chatLines = defaultChat(world);
  return world;
}

type Route = Readonly<{ method: string; path: string; query: URLSearchParams; call: RecordedCall }>;

/** Core's erase: the consent record, memories and the words of the person's room messages go. */
function erase(world: World, id: string): Response {
  if (!world.consented.has(id)) return json(404, { detail: 'No consent record' });
  world.consented.delete(id);
  world.memories.delete(id);
  world.erased.push(id);
  for (const room of world.rooms.values()) {
    room.members = room.members.filter((one) => !(one.type === 'end_user' && one.id === id));
    room.messages = room.messages.map((message) =>
      message.author?.type === 'end_user' && message.author.id === id ? { ...message, parts: [{ type: 'removed' }] } : message,
    );
  }
  return json(200, { end_user_id: id, erased: true, memories_deleted: 0, chats_deleted: 0, rooms_left: 0, room_messages_erased: 0 });
}

function consentRoute(world: World, route: Route): Response | null {
  const match = /^\/api\/memory\/end-users\/([^/]+)$/.exec(route.path);
  if (match === null) return null;
  const id = decodeURIComponent(match[1] ?? '');
  if (route.method === 'DELETE') return erase(world, id);
  if (route.method !== 'PUT') return null;
  world.consented.add(id);
  const { retention_days } = route.call.body as { retention_days?: number };
  return json(200, { end_user_id: id, retention_days: retention_days ?? null, consent_recorded_at: '2026-12-13T10:00:00+00:00' });
}

function forgetMemory(world: World, person: string, id: string): Response {
  const held = world.memories.get(person) ?? [];
  if (!held.some((memory) => memory.id === id)) return json(404, { detail: 'Memory not found' });
  world.memories.set(person, held.filter((memory) => memory.id !== id));
  return new Response(null, { status: 204 });
}

function memoryRoutes(world: World, route: Route): Response | null {
  const list = /^\/api\/memory\/end-users\/([^/]+)\/memories$/.exec(route.path);
  if (list !== null && route.method === 'GET') {
    return json(200, { memories: world.memories.get(decodeURIComponent(list[1] ?? '')) ?? [] });
  }
  const one = /^\/api\/memory\/end-users\/([^/]+)\/memories\/([^/]+)$/.exec(route.path);
  if (one === null || route.method !== 'DELETE') return null;
  return forgetMemory(world, decodeURIComponent(one[1] ?? ''), decodeURIComponent(one[2] ?? ''));
}

function nameTaken(room: WorldRoom, id: string, name: string | null): boolean {
  if (name === null) return false;
  return room.members.some((member) => member.type === 'end_user' && member.id !== id && member.name !== null && keyOf(member.name) === keyOf(name));
}

function addMember(room: WorldRoom, member: WorldMember): Response {
  if (room.members.some((one) => one.type === member.type && one.id === member.id)) return json(409, { detail: 'Already a member' });
  if (member.type === 'end_user' && nameTaken(room, member.id, member.name)) return json(409, { detail: 'That name is taken' });
  room.members.push({ type: member.type, id: member.id, name: member.name ?? null });
  return json(201, member);
}

function memberRoutes(room: WorldRoom, route: Route): Response {
  if (route.method === 'POST') return addMember(room, route.call.body as WorldMember);
  if (route.method === 'PATCH') {
    const { endUserId, name } = route.call.body as { endUserId: string; name: string };
    const member = room.members.find((one) => one.type === 'end_user' && one.id === endUserId);
    if (member === undefined) return json(404, { detail: 'Not a member' });
    if (nameTaken(room, endUserId, name)) return json(409, { detail: 'That name is taken' });
    member.name = name;
    return json(200, member);
  }
  const type = route.query.get('type');
  const id = route.query.get('id');
  const before = room.members.length;
  room.members = room.members.filter((one) => !(one.type === type && one.id === id));
  return room.members.length === before ? json(404, { detail: 'Not a member' }) : json(200, { removed: true, type, id });
}

const isEndUser = (room: WorldRoom, id: string | null): boolean => room.members.some((one) => one.type === 'end_user' && one.id === id);

function page(room: WorldRoom, route: Route): Response {
  if (!isEndUser(room, route.query.get('endUserId'))) return json(404, { detail: 'Room not found' });
  const limit = Number(route.query.get('limit') ?? '50');
  const before = route.query.get('before');
  const end = before === null ? room.messages.length : room.messages.findIndex((one) => one.id === before);
  const start = Math.max(0, end - limit);
  const messages = room.messages.slice(start, Math.max(end, 0));
  return json(200, { messages, hasMore: start > 0, nextBefore: start > 0 ? (messages[0]?.id ?? null) : null });
}

function save(world: World, room: WorldRoom, message: Omit<WorldMessage, 'id' | 'createdAt'>): WorldMessage {
  const saved = { ...message, id: nextId(world, 'msg'), createdAt: nextTime(world) };
  room.messages.push(saved);
  return saved;
}

function agentReply(world: World, room: WorldRoom, agentId: string, replyTo: string): WorldMessage {
  return save(world, room, {
    role: 'assistant',
    author: { type: 'agent', id: agentId, name: 'Coach' },
    mentions: [],
    replyTo,
    parts: [{ type: 'text', text: world.replyText(agentId) }],
    source: null,
  });
}

function turnLines(world: World, room: WorldRoom, agentId: string, asked: WorldMessage): string[] {
  const reply = agentReply(world, room, agentId, asked.id);
  return [
    `d:${JSON.stringify({ type: 'room-turn', data: { agentId, agentName: 'Coach', replyTo: asked.id } })}`,
    ...DROPPED_LINES,
    `0:${JSON.stringify(world.replyText(agentId))}`,
    `d:${JSON.stringify({ type: 'room-turn-withdraw', data: { agentId, text: 'Looking.' } })}`,
    `d:${JSON.stringify({ type: 'room-turn-end', data: { agentId, messageId: reply.id } })}`,
  ];
}

function post(world: World, room: WorldRoom, route: Route): Response {
  const body = route.call.body as {
    endUserId: string;
    content: string;
    mentions: WorldMessage['mentions'];
    replyTo?: string;
    picture?: unknown;
  };
  if (!isEndUser(room, body.endUserId)) return json(404, { detail: 'Room not found' });
  const name = room.members.find((one) => one.id === body.endUserId)?.name ?? null;
  const asked = save(world, room, {
    role: 'user',
    author: { type: 'end_user', id: body.endUserId, name },
    mentions: body.mentions,
    replyTo: body.replyTo ?? null,
    // core keeps no bytes of a picture: the message shows that one was sent
    parts: [{ type: 'text', text: body.content }, ...(body.picture === undefined ? [] : [{ type: 'picture' as const }])],
    source: null,
  });
  const agents = body.mentions.filter((one) => one.type === 'agent');
  if (agents.length === 0) return json(201, asked);
  const lines = agents.flatMap((agent) => turnLines(world, room, agent.id, asked));
  return streamOf(lines, { 'x-room-message-id': asked.id });
}

function agentPost(world: World, room: WorldRoom, route: Route): Response {
  const key = route.call.headers['idempotency-key'] ?? '';
  const held = world.agentPosts.get(key);
  if (held !== undefined) return json(201, held);
  const { agentId } = route.call.body as { agentId: string };
  if (!room.members.some((one) => one.type === 'agent' && one.id === agentId)) return json(404, { detail: 'Not a member' });
  const message = save(world, room, {
    role: 'assistant',
    author: { type: 'agent', id: agentId, name: 'Auto' },
    mentions: [],
    replyTo: null,
    parts: [{ type: 'text', text: world.replyText(agentId) }],
    source: { origin: 'product_post' },
  });
  world.agentPosts.set(key, message);
  return json(201, message);
}

function makeRoom(world: World, route: Route): Response {
  const { title, members } = route.call.body as { title: string; members: WorldMember[] };
  const room: WorldRoom = { id: nextId(world, 'room'), title, members: [], messages: [] };
  members.forEach((member) => addMember(room, { ...member, name: member.name ?? null }));
  world.rooms.set(room.id, room);
  return json(201, room);
}

function oneRoomRoute(world: World, room: WorldRoom, tail: string, route: Route): Response | null {
  if (tail === '' && route.method === 'GET') return json(200, room);
  if (tail === '' && route.method === 'DELETE') {
    world.rooms.delete(room.id);
    return json(200, { deleted: true, id: room.id });
  }
  if (tail === '/members') return memberRoutes(room, route);
  if (tail === '/messages') return route.method === 'GET' ? page(room, route) : post(world, room, route);
  return tail === '/agent-posts' ? agentPost(world, room, route) : null;
}

function roomRoutes(world: World, route: Route): Response | null {
  if (route.path === '/api/product-rooms' && route.method === 'POST') return makeRoom(world, route);
  const match = /^\/api\/product-rooms\/([^/]+)(\/[a-z-]+)?$/.exec(route.path);
  if (match === null) return null;
  const room = world.rooms.get(decodeURIComponent(match[1] ?? ''));
  if (room === undefined) return json(404, { detail: 'Room not found' });
  return oneRoomRoute(world, room, match[2] ?? '', route);
}

/** Core's report route, for a server key: an assistant reply in the end user's own private chat. */
function reportRoute(world: World, route: Route): Response | null {
  if (route.path !== '/api/v1/reports' || route.method !== 'POST') return null;
  const body = route.call.body as Record<string, unknown>;
  const user = String(body.end_user_id);
  const target = String(body.target_id);
  if (!(world.replies.get(user) ?? []).includes(target)) return json(404, { detail: { code: 'report_target_not_found' } });
  const held = world.reports.find((one) => one.body.end_user_id === user && one.body.target_id === target);
  if (held !== undefined) return json(200, { report_id: held.id, status: 'already_received' });
  const id = nextId(world, 'rep');
  world.reports.push({ body, id });
  return json(201, { report_id: id, status: 'received' });
}

/** The world's answer to one call. */
export function worldResponder(world: World): Responder {
  return (call) => {
    const url = new URL(call.url);
    const route: Route = { method: call.method, path: url.pathname, query: url.searchParams, call };
    if (route.path === '/api/chat' && route.method === 'POST') return Promise.resolve(streamOf(world.chatLines(call)));
    const answer = consentRoute(world, route) ?? memoryRoutes(world, route) ?? roomRoutes(world, route) ?? reportRoute(world, route);
    return Promise.resolve(answer ?? json(404, { detail: 'Not Found' }));
  };
}
