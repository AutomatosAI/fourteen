// One move of the library (routes.moves, /coaches/moves/{id}; PRD-006), on Coaches's stack. The
// screen only wires; it is src/library/LibraryMoveScreen.tsx.
import { useLocalSearchParams } from 'expo-router';

import { LibraryMoveScreen } from '../../../../../src/library/LibraryMoveScreen';
import { libraryMoveParam } from '../../../../../src/library/paths';

export default function LibraryMove() {
  const id = libraryMoveParam(useLocalSearchParams());
  return <LibraryMoveScreen id={id} />;
}
