// The coaches, by the fixed names the API uses: auto, trainer, chef, physio and sleep (docs/api.md,
// "Coaches"). This file is the one place that says which coaches the server has. Each is an agent in
// Automatos; the server holds which one (the AUTOMATOS_AGENT_*_ID settings) and the app never sees an
// agent's id. Auto, Trainer and Chef are always there; Physio and Sleep only while their setting is
// set. A coach the server does not have is refused everywhere as an unknown name is (400
// invalid_request): a private turn, a mention, a report. Its agent is in no room (chat/room-sync.ts
// takes it out of a room it was in), and `GET /v1/me`'s `capabilities.coaches` leaves it out. A
// frame or a message naming an agent that is none of the server's coaches names no coach.

import { z } from 'zod';

import type { AgentIds } from '../settings.js';
import { nameKeyOf } from '../text/names.js';

/** Every fixed name, in the order the API lists them. */
export const COACHES = ['auto', 'trainer', 'chef', 'physio', 'sleep'] as const;
export type Coach = (typeof COACHES)[number];

/** A coach's name as words, for a push ("Physio posted in the group.") and the room. */
export const COACH_NAMES: Readonly<Record<Coach, string>> = {
  auto: 'Auto',
  trainer: 'Trainer',
  chef: 'Chef',
  physio: 'Physio',
  sleep: 'Sleep',
};

/** The shape of a coach's name. Whether the server has that coach is `hasCoach`. */
export const coachSchema = z.enum(COACHES);

/** The agent's id of a coach the server has; null for an optional coach whose setting is not set. */
function agentIdOf(agents: AgentIds, coach: Coach): string | null {
  return agents[coach];
}

/** Whether the server has the coach: its agent is set. */
export function hasCoach(agents: AgentIds, coach: Coach): boolean {
  return agentIdOf(agents, coach) !== null;
}

/** The coaches the server has, in the API's order. */
export function coachesOf(agents: AgentIds): Coach[] {
  return COACHES.filter((coach) => hasCoach(agents, coach));
}

/** A name from a path or a body as one of the server's coaches, or null: unknown or not set. */
export function knownCoachOf(agents: AgentIds, value: unknown): Coach | null {
  const parsed = coachSchema.safeParse(value);
  return parsed.success && hasCoach(agents, parsed.data) ? parsed.data : null;
}

/** Thrown when a coach the server does not have reaches a call to Automatos: a route let it through. */
export class CoachNotSet extends Error {
  constructor() {
    super('A coach the server does not have was asked for.');
    this.name = 'CoachNotSet';
  }
}

/** The agent's id of a coach the server has. The routes refuse any other first. */
export function agentOf(agents: AgentIds, coach: Coach): string {
  const id = agentIdOf(agents, coach);
  if (id === null) throw new CoachNotSet();
  return id;
}

/** The coach an agent's public id is, or null when it is none of the server's coaches. */
export function coachOfAgent(agents: AgentIds, agentId: string | null): Coach | null {
  if (agentId === null) return null;
  const id = agentId.toLowerCase();
  return COACHES.find((coach) => agentIdOf(agents, coach) === id) ?? null;
}

/** The agents' ids of the server's coaches, in the coaches' order: who the room holds. */
export function agentIdsOf(agents: AgentIds): string[] {
  return coachesOf(agents).map((coach) => agentOf(agents, coach));
}

const COACH_NAME_KEYS: ReadonlySet<string> = new Set(COACHES.map((coach) => nameKeyOf(COACH_NAMES[coach])));

/** Whether a display name is a coach's (Auto, Trainer, Chef, Physio, Sleep), compared as names in a
 * group are (text/names.ts nameKeyOf), whether the server has that coach or not. */
export function isCoachName(name: string): boolean {
  return COACH_NAME_KEYS.has(nameKeyOf(name));
}
