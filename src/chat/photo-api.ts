// A photo in the group chat (US-209, POST /v1/groups/current/chat/photos), through the one client:
// `{ photoId, caption, alt }` and nothing else. The server answers its own photo line (201), or the
// same line again for a photoId it already posted (200), so a retry never posts it twice. The line
// is read like any timeline item (schemas.ts itemOf); one this version cannot read is refused.

import { z } from 'zod';

import type { ApiClient } from '../api/client';
import { ApiError } from '../api/errors';
import { photoRoutes } from '../photos/routes';
import { itemOf, type ChatItem } from './schemas';

export type NewPhotoPost = Readonly<{
  photoId: string;
  /** The person's words under the photo; null for none. */
  caption: string | null;
  /** The person's words for the picture, read by VoiceOver; null for none. */
  alt: string | null;
}>;

const PostedPhotoSchema = z.object({ item: z.unknown() });

export async function postChatPhoto(client: ApiClient, post: NewPhotoPost): Promise<ChatItem> {
  const body = { photoId: post.photoId, caption: post.caption, alt: post.alt };
  const answer = await client.request(photoRoutes.chat, { body, schema: PostedPhotoSchema });
  const item = itemOf(answer.item);
  if (item === null) throw new ApiError('invalid_response');
  return item;
}
