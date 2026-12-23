// Today on an iPad (PRD-009 US-906): when wide, the dry question and the week beside the group;
// narrower, the phone's one scroll in the phone's order. What the person is in the middle of stays
// where it is as the window turns.

import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

import { COLUMN_LINE, firstColumnWidth } from '../../layout/columns';
import { READING_MOST } from '../../layout/measures';
import { RAIL } from '../../layout/rail';
import { widthClass } from '../../layout/width';

const screen = readFileSync(resolve(__dirname, '../TodayScreen.tsx'), 'utf8');
const part = (from: string, to: string) =>
  screen.slice(screen.indexOf(from), screen.indexOf(to, screen.indexOf(from)));
const week = part('function TodayBody(', "/** The group's side");
const group = part('function TodayGroup(', 'type BodyProps');

describe('Today at each width the iPad standard checks', () => {
  it('is one scroll on a phone and on an iPad upright, two columns lying down', () => {
    const sizes = [320, 375, 744, 834, 1024, 1366].map(widthClass);
    expect(sizes).toEqual(['compact', 'compact', 'medium', 'medium', 'wide', 'wide']);
  });

  it('leaves each column room for a card when wide, even beside the widest rail', () => {
    for (const width of [1024, 1366]) {
      for (const rail of [RAIL.least, RAIL.most]) {
        const first = firstColumnWidth(width - rail);
        expect(first).toBeGreaterThanOrEqual(320);
        expect(first).toBeLessThanOrEqual(400);
        expect(width - rail - first - COLUMN_LINE).toBeGreaterThanOrEqual(320);
      }
    }
    // the second is never asked to set a line wider than reading text may be
    expect(READING_MOST).toBe(680);
  });
});

describe('what stands in which column', () => {
  it('puts the dry question and the week first, and the group second', () => {
    for (const card of ['<DryCard ', '<WeekCard', '<WeekAheadCard ', '<CarryOnCard />']) {
      expect(week, card).toContain(card);
      expect(group, card).not.toContain(card);
    }
    for (const card of ['<GroupTodayCard ', '<EveryDayCards ', '<TodayAsks ']) {
      expect(group, card).toContain(card);
      expect(week, card).not.toContain(card);
    }
    expect(screen).toMatch(/first=\{[^}]*<TodayBody /);
    expect(screen).toMatch(/second=\{[^}]*<TodayGroup /);
  });

  it('keeps every state the person can be in the middle of in the first column', () => {
    expect(week).toMatch(/useState<string \| null>\(null\)/);
    expect(week).toContain('<CheckInSheet');
    expect(group).not.toContain('useState');
  });

  it('takes all the room only when wide, under one title', () => {
    expect(screen).toContain("width={wide ? 'full' : 'reading'}");
    expect(screen).toContain('head={<TodayHead ');
  });
});
