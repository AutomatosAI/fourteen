// Programmes as the app asks for them, reads them and keeps them (PRD-004 US-411; docs/api.md,
// Programmes): the body is the choices and the one line, with the target as the default; a draft or
// a kept one that does not fit the shape, or has any words the safety gate holds back, is never
// shown, half or whole; and what the ask's screen says for each refusal.

import { describe, expect, it } from 'vitest';

import { ApiError } from '../../api/errors';
import { fakeServer, refused } from '../../onboarding/__tests__/fake-server';
import { deleteProgramme, keepProgramme, readProgrammes, requestProgrammeDraft } from '../api';
import { FIRST_PROGRAMME, prepareProgrammeAsk, sessionsPicked } from '../ask';
import { stateOfError, stateOfRead } from '../draft';
import { programmePath } from '../programme-path';
import { programmeRefusalWords } from '../refusals';
import { draftReadOf, ProgrammesSchema } from '../schemas';
import { PROGRAMME_COPY } from '../strings';
import { HELD_PROGRAMME, LEGS, PROGRAMME, programmeItem } from './fixtures';

const ASK = {
  weeks: 4,
  sessionsAWeek: 2,
  minutes: 30,
  kit: 'dumbbells',
  focus: 'legs',
  note: 'Bad knee',
} as const;
const DRAFTS = 'POST /v1/programmes/drafts';

describe('what is asked for', () => {
  it('starts from the person’s target, held to 1 to 5, and 3 without one', () => {
    expect(sessionsPicked(FIRST_PROGRAMME, 4)).toBe(4);
    expect(sessionsPicked(FIRST_PROGRAMME, 7)).toBe(5);
    expect(sessionsPicked(FIRST_PROGRAMME, null)).toBe(3);
    expect(sessionsPicked({ sessionsAWeek: 2 }, 4)).toBe(2);
  });

  it('sends the choices and the one line, an empty one as null', () => {
    expect(prepareProgrammeAsk({ ...FIRST_PROGRAMME, weeks: 6, note: '  Bad knee ' }, 2)).toEqual({
      ok: true,
      ask: {
        weeks: 6,
        sessionsAWeek: 2,
        minutes: 30,
        kit: 'none',
        focus: 'full_body',
        note: 'Bad knee',
      },
    });
    expect(prepareProgrammeAsk(FIRST_PROGRAMME, 2)).toMatchObject({ ask: { note: null } });
  });

  it('sends nothing that trips the safety gate', () => {
    expect(prepareProgrammeAsk({ ...FIRST_PROGRAMME, note: 'My hands are shaking' }, 2)).toEqual({
      ok: false,
      problem: { kind: 'safety', topic: 'withdrawal' },
    });
  });
});

describe('Trainer’s draft', () => {
  it('is asked for in one call and read whole, with its answer’s id', async () => {
    const server = fakeServer({
      [DRAFTS]: { status: 200, body: { draft: PROGRAMME, replyId: 'r-1' } },
    });
    expect(await requestProgrammeDraft(server.client, ASK)).toEqual({
      kind: 'draft',
      draft: { programme: PROGRAMME, replyId: 'r-1' },
    });
    expect(server.calls()).toEqual([DRAFTS]);
    expect(server.bodies()).toEqual([ASK]);
  });

  it('that does not fit the shape is refused whole', () => {
    const bad = [
      { ...PROGRAMME, weeks: 9 },
      { ...PROGRAMME, sessions: [] },
      { ...PROGRAMME, sessions: [LEGS, LEGS, LEGS, LEGS, LEGS, LEGS] },
      { ...PROGRAMME, sessions: [LEGS, { ...LEGS, parts: [] }] },
      { ...PROGRAMME, stepUp: { reps: 6, seconds: 0, extraRoundAt: [] } },
      { ...PROGRAMME, title: 'Two\nlines' },
    ];
    for (const draft of bad) {
      expect(draftReadOf({ draft, replyId: null })).toEqual({ kind: 'unreadable' });
    }
    expect(draftReadOf(null)).toEqual({ kind: 'unreadable' });
    expect(stateOfRead({ kind: 'unreadable' })).toEqual({
      kind: 'failed',
      words: PROGRAMME_COPY.couldNot,
      tryAgain: true,
    });
  });

  it('with one move’s words held back is held back whole', () => {
    const read = draftReadOf({ draft: HELD_PROGRAMME, replyId: 'r-1' });
    expect(read).toEqual({ kind: 'held' });
    expect(stateOfRead(read)).toMatchObject({ kind: 'failed', words: PROGRAMME_COPY.couldNot });
  });

  it('that Trainer could not make says so, and offers to ask again', async () => {
    const server = fakeServer({ [DRAFTS]: refused(502, 'draft_failed') });
    const error: unknown = await requestProgrammeDraft(server.client, ASK).catch((e: unknown) => e);
    expect(stateOfError(error)).toEqual({
      kind: 'failed',
      words: PROGRAMME_COPY.couldNot,
      tryAgain: true,
    });
  });
});

describe('the programmes kept', () => {
  it('are read without one this version cannot read or whose words are held back', () => {
    const read = ProgrammesSchema.parse({
      programmes: [
        programmeItem(),
        programmeItem({ id: 'p-held', content: HELD_PROGRAMME }),
        programmeItem({ id: 'p-new', content: { ...PROGRAMME, kind: 'plan' } }),
        'nothing',
      ],
    });
    expect(read).toEqual([programmeItem()]);
  });

  it('are kept as Trainer wrote them, and deleted by id', async () => {
    const { id } = programmeItem();
    const server = fakeServer({
      'POST /v1/programmes': { status: 201, body: { programme: programmeItem() } },
      'GET /v1/programmes': { status: 200, body: { programmes: [programmeItem()] } },
      [`DELETE /v1/programmes/${id}`]: { status: 204 },
    });
    expect(await keepProgramme(server.client, PROGRAMME)).toEqual(programmeItem());
    expect(await readProgrammes(server.client)).toEqual([programmeItem()]);
    await deleteProgramme(server.client, id);
    expect(server.bodies()).toEqual([{ content: PROGRAMME, by: 'trainer' }, undefined, undefined]);
    expect(programmePath('a/b')).toBe('/coaches/programmes/a%2Fb');
  });

  it('say there are five when the server will take no more', () => {
    expect(
      programmeRefusalWords(new ApiError('conflict', { status: 409, code: 'programmes_full' })),
    ).toBe(PROGRAMME_COPY.full);
    expect(programmeRefusalWords(new Error('x'))).toBe(PROGRAMME_COPY.failed);
  });
});
