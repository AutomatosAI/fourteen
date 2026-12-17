// The book's calls (docs/api.md, The book), through the one client, each answer parsed by zod
// (schemas.ts). A draft is a coach turn: the coach may take a while and may be asked twice, so it
// is sent as a stream with a longer wait for its answer (DRAFT_WAIT_MS) and read whole. Its body is
// the person's choices and words only, screened first by ask.ts (checkBeforeSend); nothing here
// carries a weight, the kilos lifted, a drink or money (src/api/__tests__/request-bodies.test.ts).

import type { ApiClient } from '../api/client';
import { ApiError } from '../api/errors';
import { parseJson } from '../api/json';
import type { Content, Recipe, Workout } from './content';
import { bookRoutes } from './routes';
import { screenedContent } from './screen-content';
import {
  BookSchema,
  DraftAnswerSchema,
  ItemAnswerSchema,
  type Book,
  type BookItem,
  type By,
  type DraftRead,
} from './schemas';

/**
 * How long any draft may take: the server ends one, both asks together, within 4 minutes
 * (docs/api.md), so the phone waits that long and a little over. Giving up sooner would leave Chef
 * or Trainer still writing, and the next ask refused (409 turn_in_progress).
 */
export const DRAFT_WAIT_MS = 250_000;
/** A draft's answer is one workout or recipe: far under this. */
const DRAFT_MOST_BYTES = 256 * 1024;

/** What Trainer is asked for: the choices, or a reply's own words. */
export type WorkoutAsk =
  | Readonly<{
      minutes: 15 | 20 | 30 | 45 | 60;
      kit: 'none' | 'band' | 'dumbbells' | 'gym';
      focus: 'full_body' | 'legs' | 'upper_body' | 'core' | 'cardio' | 'mobility';
      note: string | null;
    }>
  | Readonly<{ text: string }>;

/** What Chef is asked for: the choices, a reply's own words, or the person's photo (US-415). */
export type RecipeAsk =
  | Readonly<{
      minutes: 15 | 30 | 45 | 60;
      serves: number;
      have: string | null;
      avoid: string | null;
    }>
  | (PhotoPicks & Readonly<{ photoId: string }>)
  | Readonly<{ text: string }>;

/** What goes with a photo for Chef to cook from: the choices, less what is in the fridge. */
export type PhotoPicks = Readonly<{
  minutes: 15 | 30 | 45 | 60;
  serves: number;
  avoid: string | null;
}>;

async function readDraft<T extends Content>(
  bytes: Uint8Array,
  schema: (typeof DraftAnswerSchema)[T['kind']],
): Promise<DraftRead<T>> {
  const read = schema.safeParse(parseJson(new TextDecoder().decode(bytes))?.value);
  if (!read.success) return { kind: 'unreadable' };
  const content = screenedContent(read.data.draft as T);
  return content === null ? { kind: 'held' } : { kind: 'draft', content };
}

export async function requestWorkoutDraft(
  client: ApiClient,
  ask: WorkoutAsk,
): Promise<DraftRead<Workout>> {
  const response = await client.stream(bookRoutes.workoutDraft, {
    body: ask,
    connectTimeoutMs: DRAFT_WAIT_MS,
  });
  return readDraft<Workout>(await response.bytes(DRAFT_MOST_BYTES), DraftAnswerSchema.workout);
}

export async function requestRecipeDraft(
  client: ApiClient,
  ask: RecipeAsk,
): Promise<DraftRead<Recipe>> {
  const response = await client.stream(bookRoutes.recipeDraft, {
    body: ask,
    connectTimeoutMs: DRAFT_WAIT_MS,
  });
  return readDraft<Recipe>(await response.bytes(DRAFT_MOST_BYTES), DraftAnswerSchema.recipe);
}

export function readBook(client: ApiClient): Promise<Book> {
  return client.request(bookRoutes.read, { schema: BookSchema });
}

export function keepInBook(client: ApiClient, content: Content, by: By): Promise<BookItem> {
  return client.request(bookRoutes.add, { body: { content, by }, schema: ItemAnswerSchema });
}

export function deleteFromBook(client: ApiClient, id: string): Promise<void> {
  return client.request(bookRoutes.remove, { params: { id } });
}

export function shareWithGroup(client: ApiClient, id: string): Promise<void> {
  return client.request(bookRoutes.share, { params: { id } });
}

export function takeOutOfGroupBook(client: ApiClient, id: string): Promise<void> {
  return client.request(bookRoutes.unshare, { params: { id } });
}

export function copyToMine(client: ApiClient, id: string): Promise<BookItem> {
  return client.request(bookRoutes.copy, { params: { id }, schema: ItemAnswerSchema });
}

/** A draft answer that is not one: the words the screen shows for it. */
export function isDraftRefusal(error: unknown): boolean {
  return error instanceof ApiError && error.code === 'draft_failed';
}
