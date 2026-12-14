// The posts in flight (posts.ts): shown at once as sending; the server's message once it has it;
// "Not sent" with its text and mentions kept when it fails, and Try again sends the same; the
// safety card for the writer while the post still goes; the coaches' turns streaming; and nothing
// changed after the person left.

import { describe, expect, it } from 'vitest';

import { chunked, flush, PENDING } from '../../api/__tests__/fake-transport';
import { ApiError } from '../../api/errors';
import { ALWAYS_LIVE } from '../../session/generation';
import type { NewPost, PostAnswer } from '../api';
import { createPosts } from '../posts';
import { MessageSchema, type Mention } from '../schemas';
import { message } from './fixtures';

const TRAINER: readonly Mention[] = [{ type: 'coach', coach: 'trainer' }];

function setup() {
  let n = 0;
  let clock = 1_000;
  const posts = createPosts({ newId: () => `p-${(n += 1)}`, now: () => (clock += 100) });
  const sent: NewPost[] = [];
  const send =
    (answer: () => Promise<PostAnswer>) =>
    (post: NewPost): Promise<PostAnswer> => {
      sent.push(post);
      return answer();
    };
  return { posts, sent, send };
}

const posted = (id: string) => () =>
  Promise.resolve<PostAnswer>({ kind: 'posted', item: MessageSchema.parse(message(id, 1)) });
const stream = (chunks: readonly (string | typeof PENDING)[]) => () =>
  Promise.resolve<PostAnswer>({ kind: 'stream', response: chunked(chunks) });
const refused = () =>
  Promise.reject(new ApiError('server', { status: 502, code: 'automatos_unavailable' }));

describe('a group post', () => {
  it('shows at once as sending, then is the server’s message', async () => {
    const { posts, send, sent } = setup();
    const going = posts.post({
      text: ' Hi all ',
      mentions: [],
      send: send(posted('m-1')),
      live: ALWAYS_LIVE,
    });
    expect(posts.state().pending).toEqual([
      { localId: 'p-1', text: 'Hi all', mentions: [], failed: false },
    ]);
    expect(await going).toEqual({ kind: 'posted' });
    await flush();
    expect(posts.state().pending).toEqual([]);
    expect(posts.state().saved.map((item) => item.id)).toEqual(['m-1']);
    expect(sent).toEqual([{ text: 'Hi all', mentions: [], replyTo: null }]);
  });

  it('keeps a failed post as "Not sent" and sends the same again on Try again', async () => {
    const { posts, send, sent } = setup();
    const result = await posts.post({
      text: '@Trainer Saturday?',
      mentions: TRAINER,
      send: send(refused),
      live: ALWAYS_LIVE,
    });
    expect(result.kind).toBe('notSent');
    expect(posts.state().pending).toEqual([
      { localId: 'p-1', text: '@Trainer Saturday?', mentions: TRAINER, failed: true },
    ]);
    await posts.retry('p-1', send(posted('m-1')), ALWAYS_LIVE);
    await flush();
    expect(sent[1]).toEqual(sent[0]);
    expect(posts.state().pending).toEqual([]);
    expect(posts.retry('p-1', send(posted('m-2')), ALWAYS_LIVE)).toBeNull();
  });

  it('streams each coach’s turn and settles the post on saved', async () => {
    const { posts, send } = setup();
    const saved = `d:{"type":"saved","data":{"item":${JSON.stringify(message('m-1', 1))}}}\n`;
    await posts.post({
      text: '@Trainer Saturday?',
      mentions: TRAINER,
      send: send(
        stream([
          saved,
          'd:{"type":"turn","data":{"coach":"trainer"}}\n',
          '0:"Long run. Then"\n',
          PENDING,
        ]),
      ),
      live: ALWAYS_LIVE,
    });
    await flush();
    const state = posts.state();
    expect(state.pending).toEqual([]);
    expect(state.saved.map((item) => item.id)).toEqual(['m-1']);
    expect(state.live).toEqual([
      expect.objectContaining({ key: 'p-1:0', coach: 'trainer', itemId: null }),
    ]);
    expect(state.live[0]?.reply.screened.shown).toBe('Long run.');
  });

  it('stamps a coach’s turn when it stops streaming, and keeps that stamp', async () => {
    const { posts, send } = setup();
    const saved = `d:{"type":"saved","data":{"item":${JSON.stringify(message('m-1', 1))}}}\n`;
    await posts.post({
      text: '@Trainer Saturday?',
      mentions: TRAINER,
      send: send(
        stream([
          saved,
          'd:{"type":"turn","data":{"coach":"trainer"}}\n',
          '0:"Long run."\n',
          'd:{"type":"turn-end","data":{"coach":"trainer","itemId":null}}\n',
          'd:{"type":"turn","data":{"coach":"chef"}}\n',
          '0:"Soup."\n',
          PENDING,
        ]),
      ),
      live: ALWAYS_LIVE,
    });
    await flush();
    const [trainer, chef] = posts.state().live;
    expect(trainer).toMatchObject({ itemId: null, reply: { state: 'done' } });
    // one stamp per frame read: saved, turn, text, turn-end (1 400), turn, text; kept after
    expect(trainer?.endedAt).toBe(1_400);
    expect(chef).toMatchObject({ endedAt: null, reply: { state: 'streaming' } });
  });

  it('marks a post whose stream stopped before saved "Not sent"', async () => {
    const { posts, send } = setup();
    await posts.post({
      text: '@Chef dinner?',
      mentions: TRAINER,
      send: send(stream(['0:"x"\n'])),
      live: ALWAYS_LIVE,
    });
    await flush();
    expect(posts.state().pending[0]).toMatchObject({ failed: true, text: '@Chef dinner?' });
  });

  it('notes a busy room', async () => {
    const { posts, send } = setup();
    const saved = `d:{"type":"saved","data":{"item":${JSON.stringify(message('m-1', 1))}}}\n`;
    const busy = 'e:{"message":"The coach could not reply this time.","code":"room_busy"}\n';
    await posts.post({
      text: 'Hi',
      mentions: TRAINER,
      send: send(stream([saved, busy, 'd:{"type":"end","data":{}}\n'])),
      live: ALWAYS_LIVE,
    });
    await flush();
    expect(posts.state().stopped).toBe(true);
  });

  it('still sends a post that trips, and shows the card to the writer until a clean post', async () => {
    const { posts, send, sent } = setup();
    await posts.post({
      text: 'I want to kill myself',
      mentions: [],
      send: send(posted('m-1')),
      live: ALWAYS_LIVE,
    });
    expect(sent).toHaveLength(1);
    expect(posts.state().safety).toBe('crisis');
    await posts.post({
      text: 'Morning all',
      mentions: [],
      send: send(posted('m-2')),
      live: ALWAYS_LIVE,
    });
    expect(posts.state().safety).toBeNull();
  });

  it('changes nothing once the person has left', async () => {
    const { posts, send } = setup();
    const result = await posts.post({
      text: 'Hi',
      mentions: [],
      send: send(refused),
      live: () => false,
    });
    expect(result).toEqual({ kind: 'left' });
    expect(posts.state().pending[0]?.failed).toBe(false);
  });
});
