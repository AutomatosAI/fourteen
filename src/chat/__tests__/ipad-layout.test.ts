// The Group place on an iPad (PRD-009 US-906): when wide, the chat beside the group's week and
// dinners; narrower, the chat alone with its row for the dinners, as on a phone. One stream still,
// and turning loses no typed word: the chat stays where it is in the tree.

import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

import { NOTHING_SEEN, seenAfter, splitPanes } from '../../layout/columns';
import { widthClass } from '../../layout/width';

const read = (file: string) => readFileSync(resolve(__dirname, '../..', file), 'utf8');
const screen = read('chat/ChatScreen.tsx');
const aside = read('chat/GroupAside.tsx');

describe('the chat at each width', () => {
  it('is alone below wide, with no second column built', () => {
    for (const width of [320, 375, 744, 834]) {
      const panes = splitPanes(widthClass(width), 'first', NOTHING_SEEN);
      expect(panes.first, String(width)).toEqual({ mounted: true, hidden: false });
      expect(panes.second.mounted, String(width)).toBe(false);
    }
  });

  it('stays mounted and shown as the window turns, and the column beside it is kept', () => {
    const wide = splitPanes(widthClass(1366), 'first', NOTHING_SEEN);
    const narrow = splitPanes(widthClass(1024 - 200), 'first', seenAfter(NOTHING_SEEN, wide));
    expect(narrow.first).toEqual({ mounted: true, hidden: false });
    expect(narrow.second).toEqual({ mounted: true, hidden: true });
  });
});

describe('what stands beside it', () => {
  it('is the group’s week and its dinners, when the server has either', () => {
    expect(screen).toContain('<TwoColumns narrow="first" first={chat} second={aside} />');
    expect(screen).toContain('<GroupAside key={group.id} />');
    expect(aside).toContain('<GroupWeek');
    expect(aside).toContain('<PickWeek named={null} Week={KeptWeek}');
  });

  it('leaves the chat all the room when there is neither', () => {
    expect(screen).toContain("width={wide && aside !== null ? 'full' : 'reading'}");
    expect(read('layout/TwoColumns.tsx')).toContain('const beside = wide && second !== null;');
  });

  it('opens no stream of its own and asks for no suggestion', () => {
    for (const source of [aside, read('group-dinners/GroupDinnersScreen.tsx')]) {
      expect(source).not.toContain('useLive(');
    }
    expect(aside).not.toContain('useLiveWeek');
    expect(aside).not.toContain('useWeekScreen');
    expect(aside).not.toContain('useProposal');
  });

  it('takes the dinners’ row off the chat only while the week stands beside it', () => {
    expect(read('group-dinners/PlaceCard.tsx')).toContain('useGroupDinnersOffered() && !beside');
  });
});
