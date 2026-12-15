// The group chat's calls (docs/api.md, The group chat), through the one client. Reading: the newest
// page, a page before a cursor, or a poll after one, each parsed with zod (schemas.ts). Posting:
// `{ text, mentions, replyTo }`, with `photoId` and `alt` when a picture goes to a coach who reads
// one (US-209: Chef, while the server offers it), and nothing else
// (src/api/__tests__/request-bodies.test.ts holds it). With no coach named the server answers 201 with the message; with one, a stream
// (post-stream.ts). Callers screen the text first (checkBeforeSend): in the group the post still
// goes, and the card is shown to the writer only.

import type { ApiClient } from '../api/client';
import { ApiError } from '../api/errors';
import { parseJson } from '../api/json';
import type { StreamingResponse } from '../api/transport-types';
import { chatRoutes } from './routes';
import {
  PageSchema,
  PostedSchema,
  type ChatItem,
  type Message,
  type Mention,
  type Page,
} from './schemas';

const CREATED = 201;
/** A 201's body is one message: far under this. */
const POSTED_MOST_BYTES = 256 * 1024;

export type ReadAt = Readonly<{ before: string }> | Readonly<{ after: string }> | null;

export function readChat(client: ApiClient, at: ReadAt = null): Promise<Page> {
  return client.request(chatRoutes.read, { query: at ?? undefined, schema: PageSchema });
}

export type NewPost = Readonly<{
  text: string;
  mentions: readonly Mention[];
  replyTo: string | null;
  /** A picture for the coach mentioned (US-209); the server keeps it on the message. */
  photo?: Readonly<{ photoId: string; alt: string | null }>;
}>;

export type PostAnswer =
  | Readonly<{ kind: 'posted'; item: ChatItem }>
  | Readonly<{ kind: 'stream'; response: StreamingResponse }>;

async function postedOf(response: StreamingResponse): Promise<Message> {
  const text = new TextDecoder().decode(await response.bytes(POSTED_MOST_BYTES));
  const read = PostedSchema.safeParse(parseJson(text)?.value);
  if (!read.success) throw new ApiError('invalid_response');
  return read.data.item;
}

export async function postChatMessage(client: ApiClient, post: NewPost): Promise<PostAnswer> {
  const picture =
    post.photo === undefined ? {} : { photoId: post.photo.photoId, alt: post.photo.alt };
  const body = { text: post.text, mentions: post.mentions, replyTo: post.replyTo, ...picture };
  const response = await client.stream(chatRoutes.post, { body });
  if (response.status === CREATED) return { kind: 'posted', item: await postedOf(response) };
  return { kind: 'stream', response };
}
