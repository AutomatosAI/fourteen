// What there is for a workout's moves (PRD-004 US-414), and a picture as a screen draws it.
//
// The lookup is one read for the whole workout, kept with the book so the steps are there at a gym
// with no signal. Nothing waits on it and nothing is said when it fails: a move with nothing found,
// an older server without the route and a phone offline all look as a workout did before.
//
// A picture is held in memory only (the photos' cache, src/photos/photo-cache.ts, of its own here),
// read when a screen first draws it. One that cannot be read leaves its room and one plain line.

import { useQuery } from '@tanstack/react-query';
import { useEffect, useMemo, useState } from 'react';

import { queryKeys } from '../api/query-keys';
import { useApiClient } from '../app-state/session';
import type { Workout } from '../book/content';
import { logger } from '../lib/logger';
import { createPhotoCache } from '../photos/photo-cache';
import { lookUpMoves, pictureUri, readPicture } from './api';
import { helpFor, namesOf } from './names';
import type { MoveHelp } from './schemas';

/** Pictures held at once: more than a workout shows, and they are of moves, not of people. */
const PICTURES_HELD = 24;
const pictures = createPhotoCache(PICTURES_HELD, pictureUri);

/** Finds what there is for one of the workout's moves; null for every move until it is read. */
export function useMoveHelp(workout: Workout): (name: string) => MoveHelp | null {
  const client = useApiClient();
  const names = useMemo(() => namesOf(workout), [workout]);
  const { data } = useQuery({
    queryKey: queryKeys.moves(names),
    queryFn: () => lookUpMoves(client, names),
  });
  return useMemo(() => (name: string) => helpFor(data ?? [], name), [data]);
}

export type PictureState =
  | Readonly<{ kind: 'loading' }>
  | Readonly<{ kind: 'shown'; uri: string }>
  | Readonly<{ kind: 'gone' }>;

const LOADING: PictureState = Object.freeze({ kind: 'loading' });
const GONE: PictureState = Object.freeze({ kind: 'gone' });

function heldNow(id: string): PictureState {
  const uri = pictures.held(id);
  return uri === undefined ? LOADING : { kind: 'shown', uri };
}

/** The state of one id: mount it keyed by the id, so a new picture starts again. */
export function useMovePicture(id: string): PictureState {
  const client = useApiClient();
  const [state, setState] = useState<PictureState>(() => heldNow(id));
  useEffect(() => {
    let on = true;
    pictures
      .uriOf(id, (pictureId) => readPicture(client, pictureId))
      .then((uri) => {
        if (on) setState({ kind: 'shown', uri });
      })
      .catch((error: unknown) => {
        logger.warn(
          '[moves] a picture could not be read',
          error instanceof Error ? error.name : 'unknown',
        );
        if (on) setState(GONE);
      });
    return () => {
      on = false;
    };
  }, [client, id]);
  return state;
}
