// The voice in the player (PRD-009 US-905), mounted once by the player's screen: it looks at the
// workout on each change and, while a clock runs, a few times a second, and hands the look to the
// driver (driver.ts). It speaks only while the voice is on, no screen reader is, the watch is not
// speaking and the player is in front. Leaving the player stops it. Only wiring.

import { useCallback, useEffect, useRef, useState } from 'react';

import type { PlayerRoom } from '../../together/use-player-room';
import { VOICE_TICK_MS } from '../../voice/config';
import { englishLocale } from '../../voice/language';
import { useVoiceOn, useWatchSpeaking } from '../../voice/one-device';
import { speaker } from '../../voice/speaker';
import type { SpeakAs } from '../../voice/speaker-core';
import { useVoiceSetting } from '../../voice/use-voice-setting';
import type { Player } from '../player';
import type { Finished } from './cues';
import { createVoiceDriver, type How, type VoiceDriver } from './driver';
import { useInFront } from './use-in-front';
import { useWriter } from './use-writer';

/** The workouts whose line about an AI has been heard in this run of the app. */
const TOLD = new Set<number>();

/** How to speak: the language and the chosen voice, once the phone's voices have been read. */
function useSpeakAs(wanted: boolean, saved: string | null, rate: number): SpeakAs | null {
  const [as, setAs] = useState<SpeakAs | null>(null);
  useEffect(() => {
    if (!wanted) return undefined;
    let here = true;
    const language = englishLocale();
    void speaker
      .voiceFor(language, saved)
      .catch(() => undefined)
      .then((voice) => {
        if (here) setAs({ language, rate, ...(voice === undefined ? {} : { voice }) });
      });
    return () => {
      here = false;
    };
  }, [wanted, saved, rate]);
  return as;
}

function useDriver(): VoiceDriver {
  const [driver] = useState(() => createVoiceDriver(speaker, TOLD));
  useEffect(() => () => driver.off(), [driver]);
  return driver;
}

/** In front or not, the driver told the moment it changes. */
function useFront(driver: VoiceDriver): boolean {
  const gone = useCallback(() => driver.away(), [driver]);
  const back = useCallback(() => driver.back(), [driver]);
  return useInFront(gone, back);
}

const finishedIn = (room: PlayerRoom | null): readonly Finished[] | null =>
  room === null
    ? null
    : room.marks.filter((mark) => mark.done && !mark.you).map(({ key, name }) => ({ key, name }));

type Watched = Readonly<{
  driver: VoiceDriver;
  player: Player | null;
  /** The voice is wanted at all. */
  wanted: boolean;
  /** The player is in front and there is a way to speak. */
  as: SpeakAs | null;
  finished: readonly Finished[] | null;
  roomReadAt: number;
  writer: How['writer'];
}>;

/** Looks at the workout on each change, and on a tick while a clock runs. */
function useWatching(watched: Watched): void {
  const { driver, player, wanted, as, finished, roomReadAt, writer } = watched;
  const latest = useRef({ finished, roomReadAt, writer });
  latest.current = { finished, roomReadAt, writer };
  const running = player !== null && player.finishedAt === null && player.pausedAt === null;
  // who has finished, as one word, so that someone finishing is looked at straight away
  const who = finished?.map((each) => each.key).join(' ') ?? null;
  useEffect(() => {
    if (!wanted || player === null) {
      driver.off();
      return undefined;
    }
    if (as === null) return undefined;
    const look = () => {
      const { writer: by, ...room } = latest.current;
      driver.observe({ player, at: Date.now(), ...room }, { as, writer: by });
    };
    look();
    if (!running) return undefined;
    const timer = setInterval(look, VOICE_TICK_MS);
    return () => clearInterval(timer);
  }, [driver, player, wanted, as, running, who]);
}

/** `player` is a finished one too, when it is the watch's: that it is over is said once, as any other. */
export function useWorkoutVoice(player: Player | null, room: PlayerRoom | null): void {
  const on = useVoiceOn();
  const watch = useWatchSpeaking();
  const { voice, rate } = useVoiceSetting();
  const wanted = on && !watch && player !== null;
  const driver = useDriver();
  const front = useFront(driver);
  const as = useSpeakAs(wanted, voice, rate);
  const writer = useWriter(player, room);
  useWatching({
    driver,
    player,
    wanted,
    as: front ? as : null,
    finished: finishedIn(room),
    roomReadAt: room?.readAt ?? 0,
    writer,
  });
}
