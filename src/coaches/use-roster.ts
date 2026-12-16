// The coaches the app shows (PRD-003 US-304): the server's (GET /v1/me `capabilities.coaches`,
// roster.ts), read from the person's answer the onboarding gate already holds; the first three
// until it is read.

import { useMe } from '../onboarding/use-me';
import { FIRST_COACHES, type Coach } from './coaches';

export function useCoachRoster(): readonly Coach[] {
  return useMe().data?.capabilities.coaches ?? FIRST_COACHES;
}
