// The five coaches in the group chat (PRD-003 US-304): Physio and Sleep read and drawn as the others
// are; a coach this build does not know (one the server added after it) shown safely, as "A coach"
// with its words screened, never breaking the page; a mention of one dropped and the rest kept; a
// message with no author screened as a coach's; "Mention someone" listing only the coaches the
// server has.

import { describe, expect, it } from 'vitest';

import { mentionOptions } from '../mentions';
import { itemOf, PageSchema, type ChatItem } from '../schemas';
import { CHAT_COPY } from '../strings';
import { chatRows } from '../view';
import { BOB, message, page } from './fixtures';

const NOW = new Date('2027-01-17T12:00:00.000Z');
const rowsOf = (...raw: unknown[]) =>
  chatRows({
    items: raw.map((each) => itemOf(each)).filter((each): each is ChatItem => each !== null),
    pending: [],
    live: [],
    safety: null,
    stopped: false,
    now: NOW,
    polledFrom: null,
  }).filter((row) => row.kind !== 'day');

const byCoach = (coach: string, text: string) =>
  message('c-1', 1, { author: { type: 'coach', coach, ai: true }, text });

describe('Physio and Sleep in the chat', () => {
  it.each(['physio', 'sleep'])('reads a message from %s as that coach’s', (coach) => {
    expect(rowsOf(byCoach(coach, 'Ease into it.'))).toMatchObject([
      { kind: 'coach', coach, text: 'Ease into it.' },
    ]);
  });

  it('reads a mention of either', () => {
    const mentions = [
      { type: 'coach', coach: 'physio' },
      { type: 'coach', coach: 'sleep' },
    ];
    expect(itemOf(message('1', 1, { mentions }))).toMatchObject({ mentions });
  });
});

describe('a coach this build does not know', () => {
  it('shows its message as a coach’s with no name, never as a person’s', () => {
    const [row] = rowsOf(byCoach('nurse', 'Rest that ankle.'));
    expect(row).toMatchObject({ kind: 'coach', coach: null, text: 'Rest that ankle.' });
  });

  it('screens its words, and holds back what trips', () => {
    expect(rowsOf(byCoach('nurse', 'Good week. You deserve a pint, Bob.'))).toMatchObject([
      { kind: 'held' },
    ]);
  });

  it('drops a mention of it and keeps the others', () => {
    const mentions = [
      { type: 'coach', coach: 'nurse' },
      { type: 'coach', coach: 'trainer' },
      { type: 'member', memberId: BOB.memberId },
    ];
    expect(itemOf(message('1', 1, { mentions }))).toMatchObject({
      mentions: [
        { type: 'coach', coach: 'trainer' },
        { type: 'member', memberId: BOB.memberId },
      ],
    });
  });

  it('never breaks the page', () => {
    const read = PageSchema.parse(page([byCoach('nurse', 'Hello.'), message('2', 2)]));
    expect(read.items.map((item) => item.id)).toEqual(['c-1', '2']);
  });

  it('is named "A coach" when it is quoted', () => {
    const reply = message('2', 2, { replyTo: 'c-1' });
    const rows = rowsOf(byCoach('nurse', 'Rest that ankle.'), reply);
    expect(rows[1]).toMatchObject({
      quote: { kind: 'shown', text: CHAT_COPY.quote(CHAT_COPY.someCoach, 'Rest that ankle.') },
    });
  });
});

describe('a message with no author', () => {
  it('is screened as a coach’s words are', () => {
    const odd = message('1', 1, { author: null, text: 'Go on, have one.' });
    expect(itemOf(odd)).toMatchObject({ text: null, held: true });
    expect(rowsOf(odd)).toMatchObject([{ kind: 'held' }]);
  });
});

describe('"Mention someone"', () => {
  const coachesOf = (options: ReturnType<typeof mentionOptions>) =>
    options.flatMap((option) => (option.target.type === 'coach' ? [option.label] : []));

  it('lists the coaches the server has', () => {
    const five = ['auto', 'trainer', 'chef', 'physio', 'sleep'] as const;
    expect(coachesOf(mentionOptions([BOB], five))).toEqual([
      'Auto',
      'Trainer',
      'Chef',
      'Physio',
      'Sleep',
    ]);
  });

  it('lists the first three when the server has only those', () => {
    expect(coachesOf(mentionOptions([BOB], ['auto', 'trainer', 'chef']))).toEqual([
      'Auto',
      'Trainer',
      'Chef',
    ]);
  });

  it('says which coaches are in the room in the header line', () => {
    expect(CHAT_COPY.friends(4, ['Auto', 'Trainer', 'Chef', 'Physio', 'Sleep'])).toBe(
      '4 friends · Auto, Trainer, Chef, Physio, Sleep',
    );
  });
});
