// The group chat wired to the app (C-10, C-11; docs/api.md, The group chat). The newest page is a
// query (persisted: queryKeys.chat, screened when parsed), read on open and again when the app
// comes back to the front (TanStack's focus, src/api/app-focus.ts). On it the timeline is held in
// memory: older pages as the person scrolls up, and a poll with `after` every few seconds while
// the chat is on screen and the app is in front, never otherwise: one poll at a time, timed from
// the end of the last, backing off after failed reads (poll.ts). Every page goes through the one
// merge (merge.ts). The person's posts in flight live in one store for the session (posts.ts),
// made again after a leave so nothing reaches the next person. A post's photo (US-209) is uploaded
// and posted through the same store (posts.ts), so its Try again never posts it twice. While the
// chat is on screen it also holds the live stream (US-307, use-live.ts): while that is up the poll
// runs once a minute and at once on `changed`, and the timeline shows "Chef is answering…"
// (answering.ts); while it is not, the poll is the 5-second one, exactly as before.
// The chat is the group on screen's (src/group/use-on-screen.ts): its newest page is kept under
// that group's key, every call names the group, and each group has its own posts in flight, so a
// change of group never shows another group's timeline (the screen is drawn afresh for each group).

import { focusManager, useQuery, useQueryClient } from '@tanstack/react-query';
import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';

import type { ApiClient } from '../api/client';
import { queryKeys } from '../api/query-keys';
import { useGroupClient } from '../group/use-on-screen';
import type { ClearStep } from '../leaving/on-phone';
import { logger } from '../lib/logger';
import { currentGeneration, liveNow, type Live } from '../session/generation';
import { postChatMessage, readChat } from './api';
import { forgetGroupDrafts } from './drafts';
import { EMPTY_TIMELINE, fromNewest, withOlder, withPoll, type Timeline } from './merge';
import { chatClearSteps } from './on-phone';
import { answeringShown, askedHere } from './answering';
import type { Coach } from '../coaches/coaches';
import { catchUp, LIVE_POLL_MS, nextPollWait, POLL_MS, type PollResult } from './poll';
import { useLive } from './use-live';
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

type PollWhen = Readonly<{ on: boolean; every: number; nudge: number }>;

/**
 * Polls from the timeline's cursor while `on` (the chat on screen, the app in front), one poll at
 * a time: the next is timed from the end of the last, on the schedule in poll.ts, `every` apart
 * while reads go. A new `nudge` (a push for this group arrived, a tap on one opened the chat, or
 * the live stream said `changed`) polls at once.
 */
function usePoll(when: PollWhen, timeline: Timeline, read: ReadPage, apply: ApplyPoll) {
  const { on, every, nudge } = when;
  const cursor = useRef<string | null>(null);
  const nudged = useRef(nudge);
  cursor.current = timeline.after;
  useEffect(() => {
    if (!on) return undefined;
    const first = nudged.current === nudge ? every : 0;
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
      const next = nextPollWait(wait, result, every);
      timer = setTimeout(() => void poll(next), next);
    };
    timer = setTimeout(() => void poll(every), first);
    return () => {
      stopped = true;
      clearTimeout(timer);
    };
  }, [on, every, read, apply, nudge]);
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
  /** The coaches answering in the group now, but for the ones the person's own post shows. */
  answering: readonly Coach[];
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

/**
 * The person's posts in the group: sent through the client aimed at it, a photo uploaded first,
 * and Try again, through that group's posts in flight.
 */
function useSending(client: ApiClient, groupId: string) {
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
  return { post, retry };
}

/**
 * What is new, while the chat is on screen: the live stream (use-live.ts), and the poll, once a
 * minute while the stream is up and every 5 seconds while it is not; `readNow` polls at once.
 */
function useNews(timeline: Timeline, read: ReadPage, apply: ApplyPoll) {
  const onScreen = useOnScreen();
  const [nudge, setNudge] = useState(0);
  const readNow = useCallback(() => setNudge((count) => count + 1), []);
  const live = useLive(onScreen, readNow);
  const every = live.up ? LIVE_POLL_MS : POLL_MS;
  usePoll({ on: onScreen, every, nudge }, timeline, read, apply);
  return { onScreen, readNow, live };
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
  const { onScreen, readNow, live } = useNews(timeline, read, applyPoll);
  const older = useOlder(timeline, read, applyOlder);
  const { refetch } = query;
  const readNewest = useCallback(async () => {
    const answer = await refetch();
    const data = answer.data;
    if (data !== undefined) setTimeline((current) => fromNewest(data, current));
  }, [refetch]);
  const { post, retry } = useSending(client, groupId);
  const posts = usePostsState(groupId);
  const answering = answeringShown(live.answering, live.now, askedHere(posts));
  const reads = { query, timeline, missing, older, onScreen, readNow, readNewest };
  return { ...reads, posts, post, retry, answering };
}
