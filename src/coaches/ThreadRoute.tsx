// The thread route's screen: a coach it names that the server has opens that thread; anything else,
// and a coach the server does not have (PRD-003 US-304), goes back to Coaches.

import { Redirect } from 'expo-router';

import { routes } from '../navigation/routes';
import type { Coach } from './coaches';
import { hasCoach } from './roster';
import { ThreadScreen } from './ThreadScreen';
import { useCoachRoster } from './use-roster';

export function ThreadRoute({ coach }: { readonly coach: Coach | null }) {
  const roster = useCoachRoster();
  if (coach === null || !hasCoach(roster, coach)) return <Redirect href={routes.coaches} />;
  return <ThreadScreen coach={coach} />;
}
