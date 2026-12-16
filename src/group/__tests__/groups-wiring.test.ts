// The screens with several groups (PRD-003 US-301), read from the source (there is no React
// renderer here): the switcher at the top of Today, Group and Boards and nowhere drawn with one
// group; no screen keeps state from one group to the next; the group named for a photo and a pint;
// Share asks which group; Group settings' "Start or join another group"; a group started or joined
// comes on screen and its invite is its own; and a write to every group makes every group stale.

import { readFileSync } from 'node:fs';
import path from 'node:path';

import { describe, expect, it } from 'vitest';

import { KEY_FAMILIES, queryKeys } from '../../api/query-keys';

const source = (file: string) => readFileSync(path.resolve(__dirname, '../..', file), 'utf8');

describe('the switcher', () => {
  it('is at the top of Today, Group and Boards', () => {
    for (const file of [
      'today/TodayScreen.tsx',
      'chat/ChatScreen.tsx',
      'boards/BoardsScreen.tsx',
    ]) {
      expect(source(file), file).toContain('<GroupSwitcher />');
    }
  });

  it('draws nothing with one group, so those screens are as before', () => {
    expect(source('group/GroupSwitcher.tsx')).toMatch(
      /if \(!showsSwitcher\(groups\) \|\| onScreen === null\) return null;/,
    );
  });

  it('is a 44 pt button with words, its dot said in the label too', () => {
    const switcher = source('group/GroupSwitcher.tsx');
    expect(switcher).toContain('accessibilityRole="button"');
    expect(switcher).toContain('GROUPS_COPY.news');
    expect(switcher).toContain('minHeight: MIN_TOUCH');
  });

  it('ends its sheet with start another and join with a code', () => {
    expect(source('group/GroupsSheet.tsx')).toContain('<AddGroupRows');
    const rows = source('group/AddGroupRows.tsx');
    expect(rows).toContain('routes.startGroup');
    expect(rows).toContain('routes.join');
  });
});

describe('no flash of another group', () => {
  it('remounts the chat and Today by the group’s id, so no state crosses groups', () => {
    expect(source('chat/ChatScreen.tsx')).toMatch(/<GroupChat\s+key=\{group\.id\}/);
    expect(source('today/TodayScreen.tsx')).toMatch(/<TodayBody[^>]*key=\{/);
  });

  it('lists a group started or joined on the person at once, and names it for its invite', () => {
    expect(source('group/use-group.ts')).toMatch(/withNewGroup\(me, listed\)/);
    expect(source('group/start/InviteStep.tsx')).toContain('useNewInvite(group.id)');
  });
});

describe('a choice that goes to one group', () => {
  it('names the group for a photo on a check-in and for "Tell the group", with Change', () => {
    expect(source('today/CheckInSheet.tsx')).toContain('<GroupChoice');
    expect(source('pint/PintSheet.tsx')).toContain('<GroupChoice');
    expect(source('pint/PintSheet.tsx')).toContain('usePressPint(told.groupId)');
    expect(source('group/GroupChoice.tsx')).toMatch(/if \(!several/);
  });

  it('asks which group to share a workout or recipe into, and says where it is', () => {
    const share = source('book/ShareSheet.tsx');
    expect(share).toContain('shareTargets(own, groups)');
    expect(share).toContain('<SharedInLine');
    expect(source('book/ItemActions.tsx')).toContain("run('share', groupId)");
  });

  it('offers "Start or join another group" in Group settings, and at five says why not', () => {
    const card = source('group/settings/ForYouCard.tsx');
    expect(card).toContain('<AnotherRow />');
    expect(card).toContain('GROUPS_COPY.atMost');
    expect(card).toMatch(/canAddGroup\(groups\)/);
  });
});

describe('a write to every group', () => {
  it('makes every group’s Today, boards and days stale: the family keys, no group named', () => {
    // the family keys are the prefixes of every group's copy
    expect(queryKeys.today()).toEqual(['today']);
    expect(queryKeys.boards()).toEqual(['boards']);
    expect(KEY_FAMILIES.days.pattern).toEqual(['days']);
    expect(source('today/use-today.ts')).toMatch(
      /PERSON_WIDE_STALE = Object\.freeze\(\[\s*queryKeys\.today\(\),\s*queryKeys\.boards\(\),\s*KEY_FAMILIES\.days\.pattern,/,
    );
  });

  it('is what a check-in, a dry answer, its outbox, a plan, the targets and Health send after', () => {
    for (const file of [
      'today/CheckInSheet.tsx',
      'today/use-dry-answer.ts',
      'plans/TrainingCard.tsx',
      'targets/TargetsScreen.tsx',
      'health/use-health.ts',
    ]) {
      expect(source(file), file).toContain('useRefreshDays()');
    }
  });
});

describe('Step back and the way-out card', () => {
  it('Step back names the group on screen when there are several, and acts on it', () => {
    const row = source('sharing/StepBackRow.tsx');
    expect(row).toContain('STEP_BACK_COPY.inGroup(named)');
    expect(row).toContain('useSaveSharing()');
    expect(source('sharing/use-sharing.ts')).toContain('useGroupClient()');
  });

  it('the way-out card names the group for Step back and Leave, and reads any group', () => {
    const card = source('way-out/WayOutCard.tsx');
    expect(card).toContain('WAY_OUT_COPY.stepBackFrom(named)');
    expect(card).toContain('WAY_OUT_COPY.leaveNamed(named)');
    expect(source('way-out/use-way-out.ts')).toContain('groupsOf(me).length > 0');
  });
});

describe('the home-screen widgets with several groups', () => {
  const note = source('widgets/use-widget-note.ts');

  it('write the group on screen’s note: its boards under its own key, its name', () => {
    expect(note).toContain('queryKeys.boards(id ?? NO_GROUP_KEY)');
    expect(note).toContain('useMyGroups().onScreen');
    expect(note).not.toContain('me?.group?.name');
    expect(source('today/TodayScreen.tsx')).toContain('useWidgetNote(today, query.dataUpdatedAt)');
  });

  it('write it again when another group comes on screen', () => {
    expect(note).toMatch(/\[today, readAt, boards, id, groupName, look, live\]/);
  });

  it('come off the home screen when the group left is the note’s, from both ways out', () => {
    expect(note).toMatch(/if \(writtenFor !== null && writtenFor !== groupId\) return;/);
    expect(source('leaving/use-leaving.ts')).toContain(
      'clearWidget: () => clearWidgetFor(groupId)',
    );
    expect(source('leaving/use-no-longer-in.ts')).toContain(
      'clearWidget: () => clearWidgetFor(group.id)',
    );
  });

  it('open the pint sheet on Today for the group on screen (fourteen://pint)', () => {
    expect(source('today/TodayScreen.tsx')).toContain('<PintBar />');
    expect(source('group/GroupChoice.tsx')).toContain('picked ?? onScreen?.id');
    expect(source('pint/PintSheet.tsx')).toContain('usePressPint(told.groupId)');
  });
});
