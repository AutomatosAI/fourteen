// A private thread (routes.coachThread, /coaches/{coach}; C-14, C-09), on Coaches's stack. The
// screen only wires; it is src/coaches/ThreadRoute.tsx.
import { useLocalSearchParams } from 'expo-router';

import { coachParam } from '../../../../src/coaches/coaches';
import { ThreadRoute } from '../../../../src/coaches/ThreadRoute';

export default function CoachThread() {
  return <ThreadRoute coach={coachParam(useLocalSearchParams())} />;
}
