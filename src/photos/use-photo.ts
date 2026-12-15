// A photo from the server as a screen draws it (US-209): its data address from this session's
// in-memory cache (photo-cache.ts), read with the bearer through the one client when it is not
// held. 'loading' until then, 'gone' when the server will not show it to this person (deleted,
// blocked, not shared, no longer in the group) or it could not be read. A read that ends after the
// person left is dropped.

import { useEffect, useState } from 'react';

import { useApiClient } from '../app-state/session';
import { logger } from '../lib/logger';
import { liveNow } from '../session/generation';
import { readPhotoBytes } from './api';
import { sessionPhotos } from './photo-cache';

export type PhotoState =
  | Readonly<{ kind: 'loading' }>
  | Readonly<{ kind: 'shown'; uri: string }>
  | Readonly<{ kind: 'gone' }>;

const LOADING: PhotoState = Object.freeze({ kind: 'loading' });
const GONE: PhotoState = Object.freeze({ kind: 'gone' });

const shownOf = (uri: string | undefined): PhotoState =>
  uri === undefined ? LOADING : { kind: 'shown', uri };

export function usePhoto(id: string): PhotoState {
  const client = useApiClient();
  const [state, setState] = useState<PhotoState>(() => shownOf(sessionPhotos().held(id)));
  useEffect(() => {
    const live = liveNow();
    let on = true;
    sessionPhotos()
      .uriOf(id, (photoId) => readPhotoBytes(client, photoId))
      .then((uri) => {
        if (on && live()) setState({ kind: 'shown', uri });
      })
      .catch((error: unknown) => {
        logger.warn(
          '[photos] a photo could not be read',
          error instanceof Error ? error.name : 'unknown',
        );
        if (on && live()) setState(GONE);
      });
    return () => {
      on = false;
    };
  }, [client, id]);
  return state;
}
