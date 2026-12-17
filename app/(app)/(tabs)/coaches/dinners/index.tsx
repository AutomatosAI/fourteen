// Chef's dinners (routes.dinners, PRD-004 US-404), on Coaches's stack. The screen only wires; it is
// src/dinners/DinnersScreen.tsx.
import { useLocalSearchParams } from 'expo-router';

import { DinnersScreen } from '../../../../../src/dinners/DinnersScreen';
import { weekParam } from '../../../../../src/dinners/week';

export default function Dinners() {
  return <DinnersScreen week={weekParam(useLocalSearchParams())} />;
}
