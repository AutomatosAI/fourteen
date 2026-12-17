// One night's dinner (/coaches/dinners/{day}; PRD-004 US-404), on Coaches's stack. The screen only
// wires; it is src/dinners/DinnerScreen.tsx.
import { useLocalSearchParams } from 'expo-router';

import { DinnerScreen } from '../../../../../src/dinners/DinnerScreen';
import { draftParam, nightParam, weekParam } from '../../../../../src/dinners/week';

export default function Dinner() {
  const params = useLocalSearchParams();
  return (
    <DinnerScreen week={weekParam(params)} night={nightParam(params)} draft={draftParam(params)} />
  );
}
