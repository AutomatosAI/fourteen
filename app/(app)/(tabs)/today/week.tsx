// Your week ahead (routes.week, PRD-004 US-401), on Today's stack. The screen only wires; it is
// src/week-plan/WeekScreen.tsx.
import { useLocalSearchParams } from 'expo-router';

import { weekParam } from '../../../../src/dinners/week';
import { WeekScreen } from '../../../../src/week-plan/WeekScreen';

export default function Week() {
  return <WeekScreen week={weekParam(useLocalSearchParams())} />;
}
