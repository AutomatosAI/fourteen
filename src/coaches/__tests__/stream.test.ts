// A coach stream read frame by frame (stream.ts): text, withdraw, errors and the contract's own
// data frames, `end` read tolerantly (replyId, itemId, or nothing), unknown frames passed over, and a
// stream that stops without `end` or fails mid-read ending in `cut`.

import { describe, expect, it } from 'vitest';

import { chunked } from '../../api/__tests__/fake-transport';
import { frameOf, readCoachStream, type CoachFrame } from '../stream';

async function framesOf(chunks: readonly (string | Error)[]): Promise<readonly CoachFrame[]> {
  const frames: CoachFrame[] = [];
  await readCoachStream(chunked(chunks), (frame) => frames.push(frame));
  return frames;
}

describe('one line as a frame', () => {
  it('reads text, errors and the data frames', () => {
    expect(frameOf('0:"Easy run."')).toEqual({ kind: 'text', text: 'Easy run.' });
    expect(frameOf('e:{"message":"x","code":"room_busy"}')).toEqual({
      kind: 'error',
      code: 'room_busy',
    });
    expect(frameOf('d:{"type":"withdraw","data":{"coach":"trainer","text":"Bob."}}')).toEqual({
      kind: 'withdraw',
      text: 'Bob.',
      coach: 'trainer',
    });
    expect(frameOf('d:{"type":"turn","data":{"coach":"chef"}}')).toEqual({
      kind: 'turn',
      coach: 'chef',
    });
    expect(frameOf('d:{"type":"turn-end","data":{"coach":"chef","itemId":"m-2"}}')).toEqual({
      kind: 'turn-end',
      coach: 'chef',
      itemId: 'm-2',
    });
    expect(frameOf('d:{"type":"saved","data":{"item":{"id":"m-1"}}}')).toEqual({
      kind: 'saved',
      item: { id: 'm-1' },
    });
  });

  it('reads end with a replyId, an itemId, nothing, or data it does not know', () => {
    expect(frameOf('d:{"type":"end","data":{"replyId":"r-1"}}')).toEqual({
      kind: 'end',
      replyId: 'r-1',
      itemId: null,
    });
    expect(frameOf('d:{"type":"end","data":{"itemId":"m-1"}}')).toMatchObject({ itemId: 'm-1' });
    expect(frameOf('d:{"type":"end","data":{}}')).toEqual({
      kind: 'end',
      replyId: null,
      itemId: null,
    });
    expect(frameOf('d:{"type":"end"}')).toEqual({ kind: 'end', replyId: null, itemId: null });
    expect(frameOf('d:{"type":"end","data":{"replyId":7,"extra":true}}')).toEqual({
      kind: 'end',
      replyId: null,
      itemId: null,
    });
  });

  it('reads an unknown coach as null and passes over frames it does not know', () => {
    expect(frameOf('d:{"type":"turn","data":{"coach":"agent-9"}}')).toEqual({
      kind: 'turn',
      coach: null,
    });
    expect(frameOf('d:{"type":"usage","data":{}}')).toBeNull();
    expect(frameOf('d:not json')).toBeNull();
  });
});

describe('reading a stream', () => {
  it('hands on each frame in order, across chunk edges, and stops at end', async () => {
    const frames = await framesOf([
      '0:"Sat',
      'urday."\n0:" Rest."\nd:{"type":"end","data":{}}\n0:"x"\n',
    ]);
    expect(frames.map((frame) => frame.kind)).toEqual(['text', 'text', 'end']);
    expect(frames[0]).toEqual({ kind: 'text', text: 'Saturday.' });
  });

  it('reads a last line with no newline', async () => {
    const frames = await framesOf(['0:"Hi."\nd:{"type":"end","data":{"replyId":"r-1"}}']);
    expect(frames.at(-1)).toEqual({ kind: 'end', replyId: 'r-1', itemId: null });
  });

  it('ends in cut when the stream stops without end', async () => {
    const frames = await framesOf(['0:"Half a "\n']);
    expect(frames.map((frame) => frame.kind)).toEqual(['text', 'cut']);
  });

  it('ends in cut when the read fails, and never throws', async () => {
    const frames = await framesOf(['0:"Half."\n', new Error('socket 87.3')]);
    expect(frames.map((frame) => frame.kind)).toEqual(['text', 'cut']);
  });
});
