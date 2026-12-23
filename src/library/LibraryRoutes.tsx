// The moves library's screens as the route files mount them, on the frame (the iPad standard, T4):
// the list beside a move's page when wide, and each on its own screen otherwise
// (src/layout/ListAndItem.tsx).

import { ListAndItem } from '../layout/ListAndItem';
import { Screen } from '../ui';
import { MovePane } from './LibraryMoveScreen';
import { LibraryList } from './LibraryScreen';
import { libraryMoveOf, libraryMovePath } from './paths';

function MovesPlace({ id }: { readonly id: number | null }) {
  return (
    <ListAndItem<number>
      initial={id}
      pathOf={libraryMovePath}
      itemOf={libraryMoveOf}
      list={(onFirst) => <LibraryList onFirst={onFirst} />}
      item={(shown) => <MovePane id={shown} />}
    />
  );
}

export function LibraryScreen() {
  return <MovesPlace id={null} />;
}

export function LibraryMoveScreen({ id }: { readonly id: number | null }) {
  // a path that names no move: the page that says it is not there, with no list to stand beside
  if (id === null) {
    return (
      <Screen scroll>
        <MovePane id={null} />
      </Screen>
    );
  }
  return <MovesPlace key={id} id={id} />;
}
