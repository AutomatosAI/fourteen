// One programme (routes.programme, /coaches/programmes/{id}; PRD-004 US-411), on Coaches's stack.
// The screen only wires; it is src/programmes/ProgrammeScreen.tsx.
import { useLocalSearchParams } from 'expo-router';

import { itemParam } from '../../../../../src/book/item-path';
import { ProgrammeScreen } from '../../../../../src/programmes/routes-screens';

export default function Programme() {
  const id = itemParam(useLocalSearchParams());
  return <ProgrammeScreen id={id} />;
}
