// A picture that is asked for only once it is near the screen (near.ts), and at once when it is held
// already. It looks only while its screen is the one on view: a tab left open behind another asks for
// nothing and measures nothing. It keeps no room of its own: what it draws does, the same size with
// the picture and without, so nothing jumps when it arrives or when it can't be read.

import { useFocusEffect } from 'expo-router';
import { useCallback, useRef, useState, type ReactNode } from 'react';
import { useWindowDimensions, View } from 'react-native';

import { createNearWatch, isNear } from './near';
import { usePictureFrom, type PictureSource } from './use-moves';

const watch = createNearWatch();

type Draw = (uri: string | null) => ReactNode;
type Props = Readonly<{ source: PictureSource; id: string; children: Draw }>;

function Read({ source, id, children }: Props) {
  const state = usePictureFrom(source, id);
  return children(state.kind === 'shown' ? state.uri : null);
}

/** Mount it keyed by the id. `children` draws the picture, or what stands in for it (null). */
export function LazyPicture({ source, id, children }: Props) {
  const view = useRef<View>(null);
  const screen = useWindowDimensions().height;
  const [near, setNear] = useState(() => source.cache.held(id) !== undefined);
  useFocusEffect(
    useCallback(() => {
      if (near) return undefined;
      return watch.wait(() => {
        view.current?.measureInWindow((_x, y, width, height) => {
          if (isNear({ y, width, height }, screen)) setNear(true);
        });
      });
    }, [near, screen]),
  );
  return (
    <View ref={view} collapsable={false}>
      {near ? (
        <Read source={source} id={id}>
          {children}
        </Read>
      ) : (
        children(null)
      )}
    </View>
  );
}
