// Mentions in the message box (mentions.ts): the coaches first, then the other members; the `@`
// query before the cursor; a pick writes "@Name " and holds the mention; a mention whose text was
// deleted leaves the data; each target once; a post names a coach or not.

import { describe, expect, it } from 'vitest';

import {
  liveMentions,
  mentionOptions,
  mentionQuery,
  mentionsOf,
  namesCoach,
  optionsFor,
  pick,
} from '../mentions';
import { BOB, SAM } from './fixtures';

const OPTIONS = mentionOptions([SAM, BOB]);
const option = (label: string) => OPTIONS.find((each) => each.label === label)!;

describe('mentions', () => {
  it('lists the three coaches first, then the members but you', () => {
    expect(OPTIONS.map((each) => each.label)).toEqual(['Auto', 'Trainer', 'Chef', 'Bob']);
    expect(option('Bob').target).toEqual({ type: 'member', memberId: 'm-bob' });
  });

  it('reads the @ being typed before the cursor', () => {
    expect(mentionQuery('@', 1)).toBe('');
    expect(mentionQuery('hey @Tr', 7)).toBe('Tr');
    expect(mentionQuery('hey @Tr', 3)).toBeNull();
    expect(mentionQuery('mail@x', 6)).toBeNull();
    expect(mentionQuery('@Trainer done', 13)).toBeNull();
    expect(optionsFor(OPTIONS, 'tr').map((each) => each.label)).toEqual(['Trainer']);
  });

  it('writes "@Name " in place of the query and holds the mention', () => {
    const picked = pick('Saturday @Tr', 12, option('Trainer'), []);
    expect(picked).toEqual({ text: 'Saturday @Trainer ', cursor: 18, held: [option('Trainer')] });
  });

  it('drops a mention whose text was deleted, and sends each target once', () => {
    const held = [option('Trainer'), option('Bob'), option('Trainer')];
    expect(mentionsOf('@Trainer and @Bob', held)).toEqual([
      { type: 'coach', coach: 'trainer' },
      { type: 'member', memberId: 'm-bob' },
    ]);
    expect(liveMentions('@Trainer only', held)).toEqual([option('Trainer')]);
    expect(mentionsOf('nobody now', held)).toEqual([]);
  });

  it('a held name does not survive a longer name', () => {
    const sam = mentionOptions([{ memberId: 'm-sam2', displayName: 'Sam', you: false }]).find(
      (each) => each.label === 'Sam',
    )!;
    expect(liveMentions('@Samantha are you in?', [sam])).toEqual([]);
    expect(liveMentions('@Automatic for the people', [option('Auto')])).toEqual([]);
    expect(mentionsOf('@Automatic', [option('Auto')])).toEqual([]);
  });

  it('keeps a name at the end of the text, or before a comma, a space or a mark', () => {
    expect(liveMentions('see you @Bob', [option('Bob')])).toEqual([option('Bob')]);
    expect(liveMentions('@Auto, what now?', [option('Auto')])).toEqual([option('Auto')]);
    expect(liveMentions('@Auto?', [option('Auto')])).toEqual([option('Auto')]);
    expect(liveMentions("@Bob2 and @Bob'x and @Bob'sy", [option('Bob')])).toEqual([]);
    expect(liveMentions("it's @Bob's turn", [option('Bob')])).toEqual([option('Bob')]);
    expect(liveMentions('that is @Bob’s', [option('Bob')])).toEqual([option('Bob')]);
    expect(liveMentions('@Bobby then @Bob.', [option('Bob')])).toEqual([option('Bob')]);
  });

  it('knows a post that names a coach', () => {
    expect(namesCoach([{ type: 'member', memberId: 'm-bob' }])).toBe(false);
    expect(namesCoach([{ type: 'coach', coach: 'chef' }])).toBe(true);
  });
});
