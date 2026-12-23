// The voice between the player and the speaker: it remembers the last look (cues.ts), stops the
// speaker when a look says so, when the person goes away and when the voice is off, and puts the
// once-only line about an AI before the first step's words of a workout a coach wrote. That line
// counts as said once it has been heard to its end, so one cut off comes again with the next step.
// Nobody is named unless one of the phone's own voices speaks: with none, the engine uses its default,
// which on Android can be a voice that sends the words to its maker.
// Pure over the speaker's port.

import { COACH_NAME } from '../../coaches/strings';
import type { Line, SpeakAs, Speaker } from '../../voice/speaker-core';
import { cuesFor, type Cue, type Seen } from './cues';
import { CUE_COPY } from './strings';
import type { Writer } from './writer';

export type How = Readonly<{ as: SpeakAs; writer: Writer }>;

export type VoiceDriver = Readonly<{
  observe: (seen: Seen, how: How) => void;
  /**
   * Off the screen or in the background: quiet now, and nothing more until back(), so a tick
   * already on its way says nothing. The step is said again then.
   */
  away: () => void;
  back: () => void;
  /** The voice is off, silenced or its player gone: quiet now, and afresh when it is back. */
  off: () => void;
}>;

/** `told` holds the workouts (by when they began) whose line about an AI has been heard. */
export function createVoiceDriver(
  speaker: Pick<Speaker, 'say' | 'stop'>,
  told: Set<number>,
): VoiceDriver {
  let last: Seen | null = null;
  let gone = false;
  /** The first look since the voice began, or since the person came back. */
  let since: number | null = null;

  function lineOf(cue: Cue, workout: number, writer: Writer): Line {
    const { kind, text, due } = cue;
    if (kind !== 'step' || writer === null || told.has(workout)) return { text, due };
    const notice = CUE_COPY.aiWrote(COACH_NAME[writer]);
    return { text: `${notice} ${text}`, due, said: () => void told.add(workout) };
  }

  return Object.freeze({
    observe: (seen: Seen, { as, writer }: How) => {
      if (gone) return;
      const { cut, lines } = cuesFor(last, seen);
      since ??= seen.at;
      last = { ...seen, isRoomOld: (seen.roomReadAt ?? 0) < since };
      if (cut) speaker.stop();
      const mayName = as.voice !== undefined;
      const said = lines.filter(({ kind }) => mayName || kind !== 'room');
      if (said.length === 0) return;
      speaker.say(
        said.map((cue) => lineOf(cue, seen.player.startedAt, writer)),
        as,
      );
    },
    away: () => {
      gone = true;
      since = null;
      speaker.stop();
      if (last !== null) last = { ...last, away: true };
    },
    back: () => {
      gone = false;
    },
    off: () => {
      speaker.stop();
      since = null;
      last = null;
    },
  });
}
