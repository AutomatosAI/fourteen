// The three coaches, by the fixed names the API uses: auto, trainer and chef. Each is an agent in
// Automatos; the server holds which one (the AUTOMATOS_AGENT_*_ID settings) and the app never sees
// an agent's id. A frame or a message naming an agent that is none of the three names no coach.

import { z } from 'zod';

import type { AgentIds } from '../settings.js';

export const COACHES = ['auto', 'trainer', 'chef'] as const;
export type Coach = (typeof COACHES)[number];

export const coachSchema = z.enum(COACHES);

export function agentOf(agents: AgentIds, coach: Coach): string {
  return agents[coach];
}

/** The coach an agent's public id is, or null when it is none of the three. */
export function coachOfAgent(agents: AgentIds, agentId: string | null): Coach | null {
  if (agentId === null) return null;
  const id = agentId.toLowerCase();
  return COACHES.find((coach) => agents[coach] === id) ?? null;
}

/** The three agents' ids, in the coaches' order. */
export function agentIdsOf(agents: AgentIds): string[] {
  return COACHES.map((coach) => agents[coach]);
}
