// The thread route's screen: a coach it names that the server has opens that thread (on a wide
// window, beside the coaches); anything else, and a coach the server does not have (PRD-003 US-304),
// goes back to Coaches.

import { Redirect } from 'expo-router';

import { routes } from '../navigation/routes';
import type { Coach } from './coaches';
import { hasCoach } from './roster';
import { CoachesScreen } from './CoachesScreen';
import { useCoachRoster } from './use-roster';

export function ThreadRoute({ coach }: { readonly coach: Coach | null }) {
  const roster = useCoachRoster();
  if (coach === null || !hasCoach(roster, coach)) return <Redirect href={routes.coaches} />;
  return <CoachesScreen key={coach} initial={coach} />;
}
