// The person's group posts in flight, apart from any screen (C-10, US-112; docs/api.md, POST
// /v1/groups/current/chat/messages). A post shows at once as sending; once the server has it (the
// 201, or the stream's `saved`) it is the timeline's item. A post that fails before that is "Not
// sent" and keeps its text and mentions for Try again: nothing the person wrote is ever dropped.
// With a coach named, each coach's reply streams in its own bubble (post-stream.ts), until the
// timeline holds the reply's item. The text is screened first (checkBeforeSend): in the group the
// post still goes, and the safety card is shown to the writer only. Work that ends after the
// person left (src/session/generation.ts) changes nothing. A post with a photo (US-209) uploads it
// first (once: its Idempotency-Key and, once answered, its id are kept on the pending post), then
// goes as the server's photo line with the words as its caption (POST chat/photos: the same
// photoId again answers the same line), or, to a coach who reads pictures, on the message itself;
// so Try again never posts a photo twice. Pure over its ports (use-chat.ts wires the client).

import { memoryStore, type MemoryStore } from '../lib/memory-store';
import { checkBeforeSend, type SendTopic } from '../safety/gate';
import type { Live } from '../session/generation';
import { readCoachStream } from '../coaches/stream';
import { photoOf, uploadedDraft, type PhotoDraft, type Upload } from '../photos/draft';
import type { NewPost, PostAnswer } from './api';
import type { NewPhotoPost } from './photo-api';
import { applyPostFrame, POSTING, type CoachTurn, type PostState } from './post-stream';
import type { ChatItem, Mention } from './schemas';
import type { LiveTurn, Pending } from './view';

/** A post's photo: the draft (uploaded once), and whether it rides the message to a coach. */
export type PostPhoto = Readonly<{ draft: PhotoDraft; toCoach: boolean }>;

/** A post not yet in the timeline, with what Try again sends. */
export type PendingPost = Pending & Readonly<{ mentions: readonly Mention[]; photo?: PostPhoto }>;

/** How a photo goes: uploaded, then as the server's photo line. */
export type PhotoPorts = Readonly<{
  upload: Upload;
  sendPhoto: (post: NewPhotoPost) => Promise<ChatItem>;
  /** The post with this draft is sent: its preview file can go (photos/files.ts). */
  posted?: (draft: PhotoDraft) => void;
}>;

export type PostsState = Readonly<{
  pending: readonly PendingPost[];
  /** The person's posts as the server saved them, until a page brings them. */
  saved: readonly ChatItem[];
  live: readonly LiveTurn[];
  /** The safety card for the writer's last post when it tripped; a later post that does not clears it. */
  safety: SendTopic | null;
  /** The room was busy and not every mentioned coach answered. */
  stopped: boolean;
}>;

export const NO_POSTS: PostsState = Object.freeze({
  pending: [],
  saved: [],
  live: [],
  safety: null,
  stopped: false,
});

/** How a post ended: it went (or is going), or it was refused before the server kept it. */
export type PostResult =
  | Readonly<{ kind: 'posted' }>
  | Readonly<{ kind: 'notSent'; error: unknown }>
  | Readonly<{ kind: 'left' }>;

export type Send = (post: NewPost) => Promise<PostAnswer>;

export type PostsDeps = Readonly<{
  newId: () => string;
  /** The clock a coach's turn is stamped with when it stops streaming (ms); Date.now by default. */
  now?: () => number;
}>;

/** The post is the server's now: out of pending, into saved. */
export function settled(state: PostsState, localId: string, saved: ChatItem): PostsState {
  return {
    ...state,
    pending: state.pending.filter((post) => post.localId !== localId),
    saved: [...state.saved, saved],
  };
}

/** The post did not reach the server: "Not sent", its text and mentions kept. */
export function notSent(state: PostsState, localId: string): PostsState {
  return {
    ...state,
    pending: state.pending.map((post) =>
      post.localId === localId ? { ...post, failed: true } : post,
    ),
  };
}

/** The post's photo as the server now has it: a retry sends its id and never uploads again. */
export function withUploaded(state: PostsState, localId: string, draft: PhotoDraft): PostsState {
  return {
    ...state,
    pending: state.pending.map((post) =>
      post.localId === localId && post.photo !== undefined
        ? { ...post, photo: { ...post.photo, draft } }
        : post,
    ),
  };
}

/** When a turn stopped streaming: the time it was first seen stopped, kept from then on. */
function endedAt(turn: CoachTurn, before: LiveTurn | undefined, now: number): number | null {
  if (turn.reply.state === 'streaming') return null;
  return before?.endedAt ?? now;
}

/**
 * A post's coach turns as they stand, each keyed by the post and its place; a turn that stopped
 * streaming is stamped with `now` the first time it is seen stopped.
 */
export function withTurns(
  state: PostsState,
  localId: string,
  post: PostState,
  now: number,
): PostsState {
  const mine = (turn: LiveTurn) => turn.key.startsWith(`${localId}:`);
  const before = new Map(state.live.filter(mine).map((turn) => [turn.key, turn]));
  const turns = post.turns.map((turn, index) => {
    const key = `${localId}:${index}`;
    return { ...turn, key, endedAt: endedAt(turn, before.get(key), now) };
  });
  return {
    ...state,
    live: [...state.live.filter((turn) => !mine(turn)), ...turns],
    stopped: state.stopped || post.stopped !== null,
  };
}

/** A new post, shown at once as sending; the card when it tripped, gone when it did not. */
export function withNewPost(
  state: PostsState,
  entry: PendingPost,
  topic: SendTopic | null,
): PostsState {
  return { ...state, pending: [...state.pending, entry], safety: topic, stopped: false };
}

/** A post not sent, sent again. */
export function retried(state: PostsState, localId: string): PostsState {
  return {
    ...state,
    pending: state.pending.map((post) =>
      post.localId === localId ? { ...post, failed: false } : post,
    ),
  };
}

/** Reads a post's answer: the 201's message, or the stream to its end. */
async function readAnswer(
  store: MemoryStore<PostsState>,
  localId: string,
  answer: PostAnswer,
  live: Live,
  now: () => number,
): Promise<void> {
  if (answer.kind === 'posted') {
    store.update((state) => settled(state, localId, answer.item));
    return;
  }
  let post = POSTING;
  let kept = false;
  await readCoachStream(answer.response, (frame) => {
    if (!live()) return;
    post = applyPostFrame(post, frame);
    const saved = post.saved;
    if (saved !== null && !kept) {
      kept = true;
      store.update((state) => settled(state, localId, saved));
    }
    store.update((state) => withTurns(state, localId, post, now()));
  });
  if (live() && !kept) store.update((state) => notSent(state, localId));
}

/** A post's words as a photo's caption: null for none. */
const captionOf = (text: string) => (text === '' ? null : text);

/** Sends the post: its photo uploaded first (once, kept on the post), then the line or the message. */
async function sendOnce(
  store: MemoryStore<PostsState>,
  entry: PendingPost,
  send: Send,
  photos?: PhotoPorts,
): Promise<PostAnswer> {
  const words = { text: entry.text, mentions: entry.mentions, replyTo: null };
  if (entry.photo === undefined || photos === undefined) return send(words);
  const draft = await uploadedDraft(entry.photo.draft, photos.upload);
  store.update((state) => withUploaded(state, entry.localId, draft));
  const picture = photoOf(draft);
  if (entry.photo.toCoach) return send({ ...words, photo: picture });
  const item = await photos.sendPhoto({ ...picture, caption: captionOf(entry.text) });
  return { kind: 'posted', item };
}

export type PostInput = Readonly<{
  text: string;
  mentions: readonly Mention[];
  send: Send;
  live: Live;
  photo?: PostPhoto;
  photos?: PhotoPorts;
}>;

/** A pending post's photo, and the preview its row draws (the redrawn file, never the original). */
const pictureOf = (photo: PostPhoto) => ({ photo, previewUri: photo.draft.photo.previewUri });

export function createPosts(deps: PostsDeps) {
  const store = memoryStore<PostsState>(NO_POSTS);

  async function run(
    entry: PendingPost,
    send: Send,
    live: Live,
    photos?: PhotoPorts,
  ): Promise<PostResult> {
    let answer: PostAnswer;
    try {
      answer = await sendOnce(store, entry, send, photos);
    } catch (error) {
      if (!live()) return { kind: 'left' };
      store.update((state) => notSent(state, entry.localId));
      return { kind: 'notSent', error };
    }
    if (entry.photo !== undefined) photos?.posted?.(entry.photo.draft);
    if (!live()) return { kind: 'left' };
    void readAnswer(store, entry.localId, answer, live, deps.now ?? Date.now);
    return { kind: 'posted' };
  }

  /** The person's post: screened (the card for them alone), shown as sending, then sent. */
  function post(input: PostInput): Promise<PostResult> {
    const text = input.text.trim();
    const check = checkBeforeSend(text);
    const entry: PendingPost = {
      localId: deps.newId(),
      text,
      mentions: input.mentions,
      failed: false,
      ...(input.photo === undefined ? {} : pictureOf(input.photo)),
    };
    store.update((state) => withNewPost(state, entry, check.ok ? null : check.topic));
    return run(entry, input.send, input.live, input.photos);
  }

  /** Try again on a post that was not sent: the same text, mentions and photo (never uploaded twice). */
  function retry(
    localId: string,
    send: Send,
    live: Live,
    photos?: PhotoPorts,
  ): Promise<PostResult> | null {
    const entry = store.get().pending.find((each) => each.localId === localId && each.failed);
    if (entry === undefined) return null;
    store.update((state) => retried(state, localId));
    return run({ ...entry, failed: false }, send, live, photos);
  }

  return Object.freeze({ state: store.get, subscribe: store.subscribe, post, retry });
}

export type Posts = ReturnType<typeof createPosts>;
