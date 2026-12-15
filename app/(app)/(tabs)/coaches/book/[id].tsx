// One workout or recipe (routes.bookItem, /coaches/book/{id}; PRD-002 US-204, US-205), on
// Coaches's stack. The screen only wires; it is src/book/ItemScreen.tsx.
import { useLocalSearchParams } from 'expo-router';

import { itemParam } from '../../../../../src/book/item-path';
import { ItemRoute } from '../../../../../src/book/routes-screens';

export default function BookItem() {
  const id = itemParam(useLocalSearchParams());
  return <ItemRoute id={id} />;
}
