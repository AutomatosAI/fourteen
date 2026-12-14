// The group chat wired to the app (C-10, C-11; docs/api.md, The group chat). The newest page is a
// query (persisted: queryKeys.chat, screened when parsed), read on open and again when the app
// comes back to the front (TanStack's focus, src/api/app-focus.ts). On it the timeline is held in
// memory: older pages as the person scrolls up, and a poll with `after` every few seconds while
// the chat is on screen and the app is in front, never otherwise. Every page goes through the one
// merge (merge.ts). The person's posts in flight live in one store for the session (posts.ts),
// made again after a leave so nothing reaches the next person.

import { focusManager, useQuery } from '@tanstack/react-query';
import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';

import { queryKeys } from '../api/query-keys';
import { useApiClient } from '../app-state/session';
import { logger } from '../lib/logger';
import { currentGeneration, liveNow, type Live } from '../session/generation';
import { postChatMessage, readChat } from './api';
import { EMPTY_TIMELINE, fromNewest, withOlder, withPoll, type Timeline } from './merge';
import { createPosts, type PostResult, type Posts, type PostsState } from './posts';
import type { Mention, Page } from './schemas';

/** How often the open chat asks for what is new. */
export const POLL_MS = 5_000;
/** A poll that says `more` asks again at once, this many times at most before the next tick. */
const MORE_MOST = 5;

let made: Readonly<{ generation: number; posts: Posts }> | null = null;
let counter = 0;

/** This session's posts; a leave (a new generation) starts afresh. */
export function sessionPosts(): Posts {
  const generation = currentGeneration();
  if (made === null || made.generation !== generation) {
    made = {
      generation,
      posts: createPosts({ newId: () => `post-${generation}-${(counter += 1)}` }),
    };
  }
  return made.posts;
}

function usePostsState(): PostsState {
  const posts = sessionPosts();
  return useSyncExternalStore(posts.subscribe, posts.state, posts.state);
}

/** True while the chat is on screen and the app is in front. */
function useOnScreen(): boolean {
  const [focused, setFocused] = useState(false);
  const [front, setFront] = useState(() => focusManager.isFocused());
  useFocusEffect(
    useCallback(() => {
      setFocused(true);
      return () => setFocused(false);
    }, []),
  );
  useEffect(() => focusManager.subscribe((isFocused) => setFront(isFocused)), []);
  return focused && front;
}

type ReadPage = (at: Readonly<{ before: string }> | Readonly<{ after: string }>) => Promise<Page>;

/** Polls from the timeline's cursor while `on`; `more` asks again at once. */
function usePoll(on: boolean, timeline: Timeline, read: ReadPage, apply: (page: Page) => void) {
  const cursor = useRef<string | null>(null);
  cursor.current = timeline.after;
  useEffect(() => {
    if (!on) return undefined;
    const live = liveNow();
    let stopped = false;
    const tick = async () => {
      for (let round = 0; round < MORE_MOST; round += 1) {
        const after = cursor.current;
        if (after === null || stopped || !live()) return;
        const page = await read({ after });
        if (stopped || !live()) return;
        apply(page);
        if (!page.more) return;
      }
    };
    const timer = setInterval(() => {
      tick().catch((error: unknown) => {
        logger.warn('[chat] a poll failed', error instanceof Error ? error.name : 'unknown');
      });
    }, POLL_MS);
    return () => {
      stopped = true;
      clearInterval(timer);
    };
  }, [on, read, apply]);
}

export type Chat = Readonly<{
  /** The newest page's query: loading, failed, and the out-of-date line. */
  query: ReturnType<typeof useNewestPage>;
  timeline: Timeline;
  posts: PostsState;
  /** Automatos could not be read: the event lines show, the messages come when they can. */
  missing: boolean;
  older: Readonly<{ more: boolean; loading: boolean; load: () => void }>;
  post: (text: string, mentions: readonly Mention[]) => Promise<PostResult>;
  retry: (localId: string) => void;
}>;

function useNewestPage() {
  const client = useApiClient();
  return useQuery({ queryKey: queryKeys.chat(), queryFn: () => readChat(client) });
}

function useOlder(timeline: Timeline, read: ReadPage, apply: (page: Page) => void) {
  const [loading, setLoading] = useState(false);
  const load = useCallback(() => {
    const before = timeline.before;
    if (before === null || loading) return;
    const live = liveNow();
    setLoading(true);
    read({ before })
      .then((page) => {
        if (live()) apply(page);
      })
      .catch((error: unknown) => {
        logger.warn('[chat] an older page failed', error instanceof Error ? error.name : 'unknown');
      })
      .finally(() => setLoading(false));
  }, [timeline.before, loading, read, apply]);
  return { more: timeline.before !== null, loading, load };
}

export function useChat(): Chat {
  const client = useApiClient();
  const query = useNewestPage();
  const [timeline, setTimeline] = useState<Timeline>(EMPTY_TIMELINE);
  const [missing, setMissing] = useState(false);
  useEffect(() => {
    if (query.data === undefined) return;
    setTimeline(fromNewest(query.data));
    setMissing(query.data.messages === 'missing');
  }, [query.data]);
  const read = useCallback<ReadPage>((at) => readChat(client, at), [client]);
  const applyPoll = useCallback((page: Page) => {
    setTimeline((current) => withPoll(current, page));
    setMissing(page.messages === 'missing');
  }, []);
  const applyOlder = useCallback((page: Page) => {
    setTimeline((current) => withOlder(current, page));
  }, []);
  usePoll(useOnScreen(), timeline, read, applyPoll);
  const older = useOlder(timeline, read, applyOlder);
  const send = useCallback(
    (post: Parameters<typeof postChatMessage>[1]) => postChatMessage(client, post),
    [client],
  );
  const post = useCallback(
    (text: string, mentions: readonly Mention[]) =>
      sessionPosts().post({ text, mentions, send, live: liveNow() }),
    [send],
  );
  const retry = useCallback(
    (localId: string) => {
      const live: Live = liveNow();
      void sessionPosts().retry(localId, send, live);
    },
    [send],
  );
  return { query, timeline, posts: usePostsState(), missing, older, post, retry };
}
