// The thread route's screen: a coach it names opens that thread; anything else is Lost's.

import { Redirect } from 'expo-router';

import { routes } from '../navigation/routes';
import type { Coach } from './coaches';
import { ThreadScreen } from './ThreadScreen';

export function ThreadRoute({ coach }: { readonly coach: Coach | null }) {
  if (coach === null) return <Redirect href={routes.coaches} />;
  return <ThreadScreen coach={coach} />;
}
