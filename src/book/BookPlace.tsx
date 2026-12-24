// Workouts, Recipes and one item of either, on the frame (the iPad standard, T4): the list beside
// the page when wide, and each on its own screen otherwise (src/layout/ListAndItem.tsx).

import { ListAndItem } from '../layout/ListAndItem';
import { LoadingState } from '../ui';
import { BookList } from './BookScreen';
import type { ContentKind } from './content';
import { itemIdOf, itemPath } from './item-path';
import { ItemScreen } from './ItemScreen';
import { useBookLibrary } from './library/use-book-library';
import { kindOfItem } from './place';
import { BOOK_COPY } from './strings';
import { useBook } from './use-book';

type OnFirst = (id: string | null) => void;

/** The list an item's own screen stands beside: the one its item is in, once that is known. */
function ListOfItem({ id, onFirst }: Readonly<{ id: string; onFirst: OnFirst }>) {
  const book = useBook();
  const library = useBookLibrary();
  const kind = kindOfItem(id, book.data, library.data);
  const reading = book.data === undefined && !book.isError;
  if (kind === null && reading) return <LoadingState label={BOOK_COPY.loading} />;
  return <BookList kind={kind ?? 'workout'} onFirst={onFirst} />;
}

export type BookPlaceProps =
  Readonly<{ kind: ContentKind; id?: undefined }> | Readonly<{ kind?: undefined; id: string }>;

export function BookPlace({ kind, id }: BookPlaceProps) {
  return (
    <ListAndItem<string>
      initial={id ?? null}
      pathOf={itemPath}
      itemOf={itemIdOf}
      list={(onFirst) =>
        kind === undefined ? (
          <ListOfItem id={id} onFirst={onFirst} />
        ) : (
          <BookList kind={kind} onFirst={onFirst} />
        )
      }
      item={(shown) => <ItemScreen id={shown} />}
    />
  );
}
