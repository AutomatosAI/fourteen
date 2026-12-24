// A library on the frame (the iPad standard, T4): the list, and beside it on a wide window the page
// it opens; narrower, each is a screen of its own, as on a phone. The list says which item stands
// first beside it (`onFirst`). One tree at every width, so a search typed, a place scrolled to and
// an open sheet are there after a turn.

import { useState, type ReactNode } from 'react';
import { ScrollView, StyleSheet } from 'react-native';

import { Screen } from '../ui/Screen';
import { BesideList } from './list-router';
import { ItemPane } from './pane';
import { TwoColumns } from './TwoColumns';
import { useListDetail } from './use-list-detail';

export type ListAndItemProps<T> = Readonly<{
  /** The item a route names, or null on the list's own screen. */
  initial: T | null;
  list: (onFirst: (item: T | null) => void) => ReactNode;
  item: (item: T) => ReactNode;
  /** The name an item goes by in its own route, `[id]`. */
  param?: string;
  /** The path a row pushes for an item, and the item a path names (null for any other). */
  pathOf: (item: T) => string;
  itemOf: (path: string) => T | null;
}>;

export function ListAndItem<T extends string | number>(props: ListAndItemProps<T>) {
  const { initial, list, item, pathOf, itemOf, param = 'id' } = props;
  const [first, setFirst] = useState<T | null>(null);
  const view = useListDetail<T>(initial, first, param);
  const open = (path: string) => {
    const picked = itemOf(path);
    if (picked !== null) view.open(picked, path);
  };
  const beside = view.wide
    ? { open, marked: view.marked === null ? null : pathOf(view.marked) }
    : null;
  const toList = () => view.setPicked(null);
  const pane = { back: view.back, toList, close: initial === null ? toList : null };
  return (
    <Screen width={view.wide ? 'full' : 'reading'}>
      <BesideList beside={beside}>
        <TwoColumns
          narrow={view.narrow}
          onSecondTouch={view.hold}
          first={
            <ScrollView contentContainerStyle={styles.all} keyboardShouldPersistTaps="handled">
              {list(setFirst)}
            </ScrollView>
          }
          second={
            view.shown === null ? null : (
              <ItemPane pane={pane}>
                <ScrollView
                  key={view.shown}
                  contentContainerStyle={styles.all}
                  keyboardShouldPersistTaps="handled"
                >
                  {item(view.shown)}
                </ScrollView>
              </ItemPane>
            )
          }
        />
      </BesideList>
    </Screen>
  );
}

const styles = StyleSheet.create({ all: { flexGrow: 1 } });
