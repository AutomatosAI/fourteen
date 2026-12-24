// The queue in front of the phone's voice (PRD-009 US-905): one utterance at a time, a late one
// dropped, and a stop that cuts in the middle of a word.

import { afterEach, describe, expect, it, vi } from 'vitest';

import { logger } from '../../lib/logger';
import { createSpeaker, type SpeakRequest, type SpeechPort } from '../speaker-core';

const AS = { language: 'en-GB', rate: 1 };
const VOICES = [
  {
    identifier: 'com.apple.voice.compact.en-GB.Daniel',
    name: 'Daniel',
    quality: 'Default',
    language: 'en-GB',
  },
  {
    identifier: 'com.apple.voice.enhanced.en-US.Ava',
    name: 'Ava',
    quality: 'Enhanced',
    language: 'en-US',
  },
  { identifier: null, name: 'broken', quality: 'Default', language: 'en-GB' },
];

function speaking(over: Partial<SpeechPort> = {}, platform: 'ios' | 'android' = 'ios') {
  const spoken: { text: string; request: SpeakRequest }[] = [];
  const port = {
    speak: vi.fn((text: string, request: SpeakRequest) => void spoken.push({ text, request })),
    stop: vi.fn(async () => undefined),
    getVoices: vi.fn(async (): Promise<unknown> => VOICES),
    ...over,
  };
  let time = 1_000;
  const speaker = createSpeaker(port, platform, () => time);
  return {
    speaker,
    port,
    spoken,
    texts: () => spoken.map((each) => each.text),
    at: (index: number) => (spoken[index] as (typeof spoken)[number]).request,
    later: (ms: number) => void (time += ms),
  };
}

const line = (text: string, due = 1_000) => ({ text, due });

afterEach(() => {
  vi.restoreAllMocks();
});

describe('saying', () => {
  it('hands the engine one utterance at a time, in the system’s own audio session', () => {
    const { speaker, spoken, texts, at } = speaking();
    speaker.say([line('One.'), line('Two.')], { ...AS, voice: 'v' });
    expect(texts()).toEqual(['One.']);
    expect(spoken[0]?.request).toMatchObject({
      language: 'en-GB',
      voice: 'v',
      rate: 1,
      pitch: 1,
      useApplicationAudioSession: false,
    });
    at(0).onDone();
    expect(texts()).toEqual(['One.', 'Two.']);
  });

  it('drops a line that has waited more than a second and a half past its moment', () => {
    const { speaker, texts, at, later } = speaking();
    speaker.say([line('Long.'), line('3'), line('Later.', 2_500)], AS);
    later(1_501);
    at(0).onDone();
    expect(texts()).toEqual(['Long.', 'Later.']);
  });

  it('says a line waiting a second and a half, and drops one already later than that', () => {
    const { speaker, texts, at, later } = speaking();
    speaker.say([line('Long.'), line('3')], AS);
    later(1_500);
    at(0).onDone();
    expect(texts()).toEqual(['Long.', '3']);
    at(1).onDone();
    speaker.say([line('Old.', 0)], AS);
    expect(texts()).toEqual(['Long.', '3']);
  });

  it('calls a line said only when it was heard to its end', () => {
    vi.spyOn(logger, 'warn').mockImplementation(() => undefined);
    const { speaker, at } = speaking();
    const said = vi.fn();
    speaker.say([{ text: 'Cut.', due: 1_000, said }], AS);
    at(0).onStopped();
    speaker.say([{ text: 'Failed.', due: 1_000, said }], AS);
    at(1).onError(new Error('no engine'));
    expect(said).not.toHaveBeenCalled();
    speaker.say([{ text: 'Heard.', due: 1_000, said }], AS);
    at(2).onDone();
    expect(said).toHaveBeenCalledTimes(1);
  });

  it('goes on to the next when the engine will not take one', () => {
    vi.spyOn(logger, 'warn').mockImplementation(() => undefined);
    const speak = vi.fn((text: string) => {
      if (text === 'Bad.') throw new Error('refused');
    });
    const { speaker } = speaking({ speak });
    speaker.say([line('Bad.'), line('Good.')], AS);
    expect(speak).toHaveBeenCalledTimes(2);
  });

  it('gives Android’s engine the language alone', () => {
    const { speaker, at } = speaking({}, 'android');
    speaker.say([line('One.')], AS);
    expect(at(0).language).toBe('en');
  });
});

describe('stopping', () => {
  it('cuts the utterance, forgets the waiting ones and ignores what the cut one says after', () => {
    const { speaker, port, texts, at } = speaking();
    const said = vi.fn();
    speaker.say([{ text: 'One.', due: 1_000, said }, line('Two.')], AS);
    speaker.stop();
    expect(port.stop).toHaveBeenCalledTimes(1);
    speaker.say([line('Three.'), line('Four.')], AS);
    at(0).onDone();
    at(0).onStopped();
    expect(said).not.toHaveBeenCalled();
    expect(texts()).toEqual(['One.', 'Three.']);
    at(1).onDone();
    expect(texts()).toEqual(['One.', 'Three.', 'Four.']);
  });

  it('asks nothing of an engine that has nothing to say', () => {
    const { speaker, port, at } = speaking();
    speaker.stop();
    speaker.say([line('One.')], AS);
    at(0).onDone();
    speaker.stop();
    expect(port.stop).not.toHaveBeenCalled();
  });

  it('logs an engine that will not stop', async () => {
    const warn = vi.spyOn(logger, 'warn').mockImplementation(() => undefined);
    const { speaker } = speaking({ stop: async () => Promise.reject(new Error('busy')) });
    speaker.say([line('One.')], AS);
    speaker.stop();
    await vi.waitFor(() => expect(warn).toHaveBeenCalledTimes(1));
  });
});

describe('the phone’s voices', () => {
  it('reads them once, and takes the saved one while the phone has it, else the best', async () => {
    const { speaker, port } = speaking();
    const daniel = 'com.apple.voice.compact.en-GB.Daniel';
    expect(await speaker.voiceFor('en-GB', null)).toBe(daniel);
    expect(await speaker.voiceFor('en-GB', 'com.apple.voice.gone')).toBe(daniel);
    expect(await speaker.voiceFor('en-GB', 'com.apple.voice.enhanced.en-US.Ava')).toBe(
      'com.apple.voice.enhanced.en-US.Ava',
    );
    expect(port.getVoices).toHaveBeenCalledTimes(1);
  });

  it('lists them afresh for Settings, best first, dropping any that does not parse', async () => {
    const { speaker, port } = speaking();
    const listed = await speaker.choicesFor('en-GB');
    await speaker.choicesFor('en-GB');
    expect(listed.map((each) => (each.kind === 'voice' ? each.name : each.kind))).toEqual([
      'automatic',
      'Ava',
      'Daniel',
    ]);
    expect(port.getVoices).toHaveBeenCalledTimes(2);
  });

  it('offers Automatic alone when they fail to load, and reads again next time', async () => {
    vi.spyOn(logger, 'warn').mockImplementation(() => undefined);
    const getVoices = vi
      .fn<() => Promise<unknown>>()
      .mockRejectedValueOnce(new Error('not ready'))
      .mockResolvedValue(VOICES);
    const { speaker } = speaking({ getVoices });
    expect(await speaker.voiceFor('en-GB', null)).toBeUndefined();
    expect(await speaker.voiceFor('en-GB', null)).toContain('Daniel');
  });
});
