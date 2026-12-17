// The session that comes next (PRD-004 US-411, and what the week screen shows): in turn round the
// programme, each at the step the person is at, and what Start hands the player; with the words the
// page says it in. The screens that draw it are read as source, to hold their wiring.

import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import { startPlayer } from '../../workouts/player';
import { sessionOf, sessionsAhead, startInputOf } from '../next-session';
import { ProgrammesSchema } from '../schemas';
import { NO_STEPS, recordOf, weekOfProgramme, withFinished, withKept } from '../steps/record';
import { PROGRAMME_COPY } from '../strings';
import { doneWords, sizeWords, stepUpWords, stepWords, weekWords } from '../words';
import { PROGRAMME, programmeItem } from './fixtures';

const ITEM = ProgrammesSchema.parse({ programmes: [programmeItem()] })[0]!;
const KEPT = withKept(NO_STEPS, ITEM.id, { type: 'yoga', replyId: null, now: 1 });
const AFTER_LEGS = withFinished(KEPT, {
  id: ITEM.id,
  session: 0,
  weeks: 4,
  hit: true,
  day: '2026-12-14',
  now: 10,
});
const source = (file: string) => readFileSync(join(__dirname, '..', file), 'utf8');

describe('the next session', () => {
  it('is the first to begin with, as Trainer wrote it', () => {
    const [next] = sessionsAhead(ITEM, NO_STEPS, 1);
    expect(next).toMatchObject({ session: 0, sessions: 2, weeks: 4, type: 'strength' });
    expect(next?.workout).toEqual(PROGRAMME.sessions[0]);
  });

  it('then goes round, each session at its own step', () => {
    const ahead = sessionsAhead(ITEM, AFTER_LEGS, 3);
    expect(ahead.map((each) => each.workout.title)).toEqual(['Push', 'Legs', 'Push']);
    expect(ahead[1]?.workout.parts[1]?.moves.map((move) => move.reps ?? move.seconds)).toEqual([
      12, 40,
    ]);
    expect(ahead[0]?.workout).toEqual(PROGRAMME.sessions[1]);
    expect(sessionOf(ITEM, AFTER_LEGS, 7)).toBeNull();
  });

  it('starts in the player at that step, with which session it is', () => {
    const legs = sessionOf(ITEM, AFTER_LEGS, 0)!;
    const input = startInputOf(legs);
    expect(input).toEqual({
      itemId: null,
      type: 'yoga',
      workout: legs.workout,
      programme: { id: ITEM.id, session: 0, weeks: 4 },
    });
    expect(startPlayer({ ...input, now: 5 }).programme).toEqual(input.programme);
  });
});

describe('a programme in words', () => {
  it('says its size, its steps from 1, and how it steps up', () => {
    expect(sizeWords(PROGRAMME)).toBe('4 weeks · 2 sessions');
    expect(stepWords(PROGRAMME, 0)).toBe('Step 1 of 4');
    expect(stepUpWords(PROGRAMME)).toBe(
      'Each step adds 2 more reps and 10 more seconds a move. An extra round from step 4.',
    );
    const flat = { ...PROGRAMME, stepUp: { reps: 0, seconds: 0, extraRoundAt: [4] } };
    expect(stepUpWords(flat)).toBeNull();
  });

  it('says where the person is in its weeks, and when a session was last done', () => {
    expect(weekWords(PROGRAMME, null)).toBe(PROGRAMME_COPY.notStarted);
    expect(weekWords(PROGRAMME, { week: 2, over: false })).toBe('Week 2 of 4');
    expect(weekWords(PROGRAMME, { week: 4, over: true })).toBe(PROGRAMME_COPY.over(4));
    expect(weekOfProgramme(recordOf(KEPT, ITEM.id), PROGRAMME, '2026-12-17')).toBeNull();
    expect(doneWords({ step: 0, upIn: null, doneAt: null })).toBe('Not done yet');
    const at = new Date(2026, 11, 14, 12).getTime();
    expect(doneWords({ step: 0, upIn: null, doneAt: at })).toMatch(/^Last done Monday 14 December/);
  });
});

describe('the screens', () => {
  it('show the draft whole, with the AI caption and the way to report it, before Keep', () => {
    const view = source('DraftView.tsx');
    const at = (words: string) => {
      expect(view).toContain(words);
      return view.lastIndexOf(words);
    };
    expect(at('<Sessions programme={programme} />')).toBeLessThan(at('PROGRAMME_COPY.keep'));
    expect(view).toContain('BOOK_COPY.writtenByAi(COACH_NAME.trainer)');
    expect(view).toContain('PLAYER_COPY.stop');
    expect(view).toContain("target={{ kind: 'reply', coach: 'trainer', replyId }}");
  });

  it('ask for the wording before Trainer is asked and before a draft is kept', () => {
    const ask = source('AskProgrammeScreen.tsx');
    expect(ask).toContain('more.first(() => draft.ask(choices, target))');
    expect(ask).toContain('more.first(() => run(draft))');
  });

  it('are nothing from a server without programmes', () => {
    expect(source('ProgrammesSection.tsx')).toContain('if (!offered) return null;');
    expect(source('use-programmes.ts')).toContain('enabled,');
    expect(source('ProgrammeScreen.tsx')).toContain('asked={offered && id !== null}');
  });

  it('offer no sixth, and ask before a delete and a step back', () => {
    expect(source('ProgrammesSection.tsx')).toContain('items.length >= PROGRAMMES_MOST');
    expect(source('ProgrammeScreen.tsx')).toContain('onPress={() => setAsking(true)}');
    expect(source('SessionCard.tsx')).toContain('onPress={() => setAsking(true)}');
  });
});
