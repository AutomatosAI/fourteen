// The group chat wired to the app (C-10, C-11; docs/api.md, The group chat). The newest page is a
// query (persisted: queryKeys.chat, screened when parsed), read on open and again when the app
// comes back to the front (TanStack's focus, src/api/app-focus.ts). On it the timeline is held in
// memory: older pages as the person scrolls up, and a poll with `after` every few seconds while
// the chat is on screen and the app is in front, never otherwise: one poll at a time, timed from
// the end of the last, backing off after failed reads (poll.ts). Every page goes through the one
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
import { catchUp, nextPollWait, POLL_MS, type PollResult } from './poll';
import { createPosts, type PostResult, type Posts, type PostsState } from './posts';
import type { Mention, Page } from './schemas';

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

type ApplyPoll = (page: Page, startedAt: number) => void;

/**
 * Polls from the timeline's cursor while `on` (the chat on screen, the app in front), one poll at
 * a time: the next is timed from the end of the last, on the schedule in poll.ts.
 */
function usePoll(on: boolean, timeline: Timeline, read: ReadPage, apply: ApplyPoll) {
  const cursor = useRef<string | null>(null);
  cursor.current = timeline.after;
  useEffect(() => {
    if (!on) return undefined;
    const live = liveNow();
    let stopped = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const alive = () => !stopped && live();
    const poll = async (wait: number) => {
      const result = await catchUp({ from: cursor.current, read, apply, alive, now: Date.now })
        .then((): PollResult => 'ok')
        .catch((error: unknown): PollResult => {
          logger.warn('[chat] a poll failed', error instanceof Error ? error.name : 'unknown');
          return 'failed';
        });
      if (!alive()) return;
      const next = nextPollWait(wait, result);
      timer = setTimeout(() => void poll(next), next);
    };
    timer = setTimeout(() => void poll(POLL_MS), POLL_MS);
    return () => {
      stopped = true;
      clearTimeout(timer);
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
    const data = query.data;
    if (data === undefined) return;
    setTimeline((current) => fromNewest(data, current));
    setMissing(data.messages === 'missing');
  }, [query.data]);
  const read = useCallback<ReadPage>((at) => readChat(client, at), [client]);
  const applyPoll = useCallback((page: Page, startedAt: number) => {
    setTimeline((current) => withPoll(current, page, startedAt));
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
