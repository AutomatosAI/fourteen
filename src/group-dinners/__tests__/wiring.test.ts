// What the group's dinners' screens and cards must do, read from their sources: nothing against a
// server without them, one stream and no second one, the list drawn from `list`, the wording asked
// for before the first share, tick or added thing, and one sheet at a time.

import { readFileSync } from 'node:fs';

import { describe, expect, it } from 'vitest';

import { SRC, sourceFiles } from '../../lib/__tests__/phone-only';

const read = (file: string) => readFileSync(file, 'utf8').replace(/^\s*(\/\/|\/?\*).*$/gm, '');
const code = (file: string) => read(`${SRC}/group-dinners/${file}`);
const all = sourceFiles(`${SRC}/group-dinners`).map(read);

describe('a server without a group’s dinners', () => {
  it.each([
    'ShareWeek.tsx',
    'PlaceCard.tsx',
    'TonightCard.tsx',
    'DinnersLine.tsx',
    'GroupDinnersScreen.tsx',
    'use-group-dinners.ts',
    'use-ticks.ts',
  ])('is asked for nothing and draws nothing in %s', (file) => {
    expect(code(file)).toMatch(/useGroupDinnersOffered\(\)/);
  });
});

describe('the way to the group’s dinners', () => {
  it('is on Today, in the Group place and on the chat’s line', () => {
    expect(read(`${SRC}/today/TodayScreen.tsx`)).toMatch(/<WeekAheadCard [^>]*>\s*<TonightCard /);
    expect(read(`${SRC}/chat/ChatScreen.tsx`)).toMatch(/<ChatHead [^>]*>\s*<PlaceCard \/>/);
    expect(read(`${SRC}/chat/ChatRow.tsx`)).toContain('<DinnersLine week={row.dinnersWeek}');
  });
});

describe('the group’s list', () => {
  it('listens to the chat’s stream and opens none of its own', () => {
    expect(code('use-live-week.ts')).toContain("from '../chat/use-live'");
    expect(all.filter((source) => /\breadLive\b|EventSource|\.stream\(/.test(source))).toEqual([]);
  });

  it('is drawn from the list, never from the dinners’ shopping', () => {
    expect(all.filter((source) => /content\.shopping\b/.test(source))).toEqual([]);
  });
});

describe('the wording 2027-06', () => {
  it.each(['use-share.ts', 'GroupList.tsx', 'AddThing.tsx'])('is asked for first in %s', (file) => {
    expect(code(file)).toMatch(/useMoreFirst\(SHARED_WORDING\)/);
    expect(code(file)).toMatch(/\bfirst\(/);
  });

  it.each(['ShareWeek.tsx', 'AddThing.tsx'])('takes its place in the one sheet of %s', (file) => {
    expect(code(file).match(/<Sheet\b/g)).toHaveLength(1);
    expect(code(file)).toContain('<AddedLines');
    expect(code(file)).not.toMatch(/<(MoreFirstSheet|ShareSheet|ConfirmSheet)\b/);
  });
});
