// The group chat wired to the app (C-10, C-11; docs/api.md, The group chat). The newest page is a
// query (persisted: queryKeys.chat, screened when parsed), read on open and again when the app
// comes back to the front (TanStack's focus, src/api/app-focus.ts). On it the timeline is held in
// memory: older pages as the person scrolls up, and a poll with `after` every few seconds while
// the chat is on screen and the app is in front, never otherwise: one poll at a time, timed from
// the end of the last, backing off after failed reads (poll.ts). Every page goes through the one
// merge (merge.ts). The person's posts in flight live in one store for the session (posts.ts),
// made again after a leave so nothing reaches the next person. A post's photo (US-209) is uploaded
// and posted through the same store (posts.ts), so its Try again never posts it twice. The chat is
// the group on screen's (src/group/use-on-screen.ts): its newest page is kept under that group's
// key, every call names the group, and each group has its own posts in flight, so a change of
// group never shows another group's timeline (the screen is drawn afresh for each group).

import { focusManager, useQuery, useQueryClient } from '@tanstack/react-query';
import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';

import { queryKeys } from '../api/query-keys';
import { useApiClient } from '../app-state/session';
import { useGroupClient } from '../group/use-on-screen';
import type { ClearStep } from '../leaving/on-phone';
import { logger } from '../lib/logger';
import { currentGeneration, liveNow, type Live } from '../session/generation';
import { postChatMessage, readChat } from './api';
import { forgetGroupDrafts } from './drafts';
import { EMPTY_TIMELINE, fromNewest, withOlder, withPoll, type Timeline } from './merge';
import { chatClearSteps } from './on-phone';
import { catchUp, nextPollWait, POLL_MS, type PollResult } from './poll';
import { uploadPhoto } from '../photos/api';
import { dropPreview } from '../photos/files';
import { forgetSessionPhotos } from '../photos/photo-cache';
import { postChatPhoto } from './photo-api';
import {
  createPosts,
  type PhotoPorts,
  type PostPhoto,
  type PostResult,
  type Posts,
  type PostsState,
} from './posts';
import type { Mention, Page } from './schemas';

let made: Readonly<{ generation: number; posts: ReadonlyMap<string, Posts> }> | null = null;
let counter = 0;

/** This session's posts in a group's chat; a leave (a new generation) starts afresh. */
export function sessionPosts(groupId: string): Posts {
  const generation = currentGeneration();
  const held = made !== null && made.generation === generation ? made.posts : new Map();
  const found = held.get(groupId);
  if (found !== undefined) return found;
  const posts = createPosts({ newId: () => `post-${generation}-${(counter += 1)}` });
  made = { generation, posts: new Map([...held, [groupId, posts]]) };
  return posts;
}

/** The person is no longer in a group: its posts in flight go (on-phone.ts); every group's unnamed. */
export function forgetSessionPosts(groupId?: string): void {
  if (made === null || groupId === undefined) {
    made = null;
    return;
  }
  made = { ...made, posts: new Map([...made.posts].filter(([id]) => id !== groupId)) };
}

/**
 * The chat's "clear this" steps for leaving a group (src/leaving/on-phone.ts): its pages and
 * posts, its unsent words, and the pictures read back.
 */
export function useChatClearing(): (groupId: string) => readonly ClearStep[] {
  const queryClient = useQueryClient();
  return useCallback(
    (groupId: string) => [
      ...chatClearSteps(queryClient, groupId, forgetSessionPosts, forgetGroupDrafts),
      forgetSessionPhotos,
    ],
    [queryClient],
  );
}

function usePostsState(groupId: string): PostsState {
  const posts = sessionPosts(groupId);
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
 * a time: the next is timed from the end of the last, on the schedule in poll.ts. A new `nudge` (a
 * push for this group arrived, or a tap on one opened the chat) polls at once.
 */
function usePoll(on: boolean, timeline: Timeline, read: ReadPage, apply: ApplyPoll, nudge: number) {
  const cursor = useRef<string | null>(null);
  const nudged = useRef(nudge);
  cursor.current = timeline.after;
  useEffect(() => {
    if (!on) return undefined;
    const first = nudged.current === nudge ? POLL_MS : 0;
    nudged.current = nudge;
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
    timer = setTimeout(() => void poll(POLL_MS), first);
    return () => {
      stopped = true;
      clearTimeout(timer);
    };
  }, [on, read, apply, nudge]);
}

export type Chat = Readonly<{
  /** The newest page's query: loading, failed, and the out-of-date line. */
  query: ReturnType<typeof useNewestPage>;
  timeline: Timeline;
  posts: PostsState;
  /** Automatos could not be read: the event lines show, the messages come when they can. */
  missing: boolean;
  older: Readonly<{ more: boolean; loading: boolean; load: () => void }>;
  post: (text: string, mentions: readonly Mention[], photo?: PostPhoto) => Promise<PostResult>;
  retry: (localId: string) => void;
  /** The chat is on screen and the app in front. */
  onScreen: boolean;
  /** Asks for what is new at once (a push for this group arrived). */
  readNow: () => void;
  /** Reads the newest page again and starts the timeline from it (after a block). */
  readNewest: () => Promise<void>;
}>;

/** How a post's photo goes: uploaded, then as the server's photo line (US-209). */
function usePhotoPorts(): PhotoPorts {
  const { client } = useGroupClient();
  return useMemo(
    () => ({
      upload: (photo, key) => uploadPhoto(client, photo, key),
      sendPhoto: (each) => postChatPhoto(client, each),
      posted: (draft) => dropPreview(draft.photo.previewUri),
    }),
    [client],
  );
}

function useNewestPage() {
  const { client, groupId } = useGroupClient();
  return useQuery({ queryKey: queryKeys.chat(groupId), queryFn: () => readChat(client) });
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
  const { client, groupId } = useGroupClient();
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
  const onScreen = useOnScreen();
  const [nudge, setNudge] = useState(0);
  const readNow = useCallback(() => setNudge((count) => count + 1), []);
  usePoll(onScreen, timeline, read, applyPoll, nudge);
  const older = useOlder(timeline, read, applyOlder);
  const { refetch } = query;
  const readNewest = useCallback(async () => {
    const answer = await refetch();
    const data = answer.data;
    if (data !== undefined) setTimeline((current) => fromNewest(data, current));
  }, [refetch]);
  const send = useCallback(
    (post: Parameters<typeof postChatMessage>[1]) => postChatMessage(client, post),
    [client],
  );
  const photos = usePhotoPorts();
  const post = useCallback(
    (text: string, mentions: readonly Mention[], photo?: PostPhoto) =>
      sessionPosts(groupId).post({ text, mentions, send, live: liveNow(), photo, photos }),
    [groupId, send, photos],
  );
  const retry = useCallback(
    (localId: string) => {
      const live: Live = liveNow();
      void sessionPosts(groupId).retry(localId, send, live, photos);
    },
    [groupId, send, photos],
  );
  const posts = usePostsState(groupId);
  return { query, timeline, posts, missing, older, post, retry, onScreen, readNow, readNewest };
}
