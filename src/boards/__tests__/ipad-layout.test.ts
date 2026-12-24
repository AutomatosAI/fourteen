// Boards on an iPad (PRD-009 US-906): when wide, the table beside the race, the week's split and the
// group's target; narrower, they head the table as on a phone. At each width the iPad standard
// checks (T11), the table has at least a small phone's room.

import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

import { NOTHING_SEEN, firstColumnWidth, splitPanes } from '../../layout/columns';
import { RAIL } from '../../layout/rail';
import { widthClass } from '../../layout/width';

const read = (file: string) => readFileSync(resolve(__dirname, '..', file), 'utf8');
const screen = read('BoardsScreen.tsx');

describe('the table and its charts at each width', () => {
  it('shows the table alone below wide, and builds no second column it has never shown', () => {
    for (const width of [320, 375, 744, 834]) {
      const panes = splitPanes(widthClass(width), 'first', NOTHING_SEEN);
      expect(panes.second.mounted, String(width)).toBe(false);
      expect(panes.first.hidden, String(width)).toBe(false);
    }
  });

  it('gives the table no less than a small phone’s width beside the charts', () => {
    for (const width of [1024, 1366]) {
      expect(splitPanes(widthClass(width), 'first', NOTHING_SEEN).second.hidden).toBe(false);
      expect(firstColumnWidth(width - RAIL.most)).toBeGreaterThanOrEqual(320);
    }
  });
});

describe('where the charts stand', () => {
  it('draws the race, the split and the target in one place at a time', () => {
    const charts = read('BoardCharts.tsx');
    for (const card of ['<RaceCard ', '<SplitCard ', '<GroupTargetCard />']) {
      expect(charts, card).toContain(card);
      expect(screen, card).not.toContain(card);
    }
    expect(screen).toContain('charts={wide ? null : charts}');
    expect(screen).toContain('narrow="first"');
    expect(screen).toContain("width={wide ? 'full' : 'reading'}");
  });

  it('keeps the way the race is counted through a turn', () => {
    expect(screen).toContain("useState<RaceMode>('week')");
    expect(read('RaceCard.tsx')).not.toContain("useState<RaceMode>('week')");
  });
});
