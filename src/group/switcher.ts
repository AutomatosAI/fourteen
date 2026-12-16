// The switcher and its sheet (PRD-003 US-301), as plain data: with two or more groups, the group
// on screen's name with a small arrow at the top of Today, Group and Boards; the sheet lists the
// groups, the one on screen marked and a dot (with words, never the colour alone) where its chat
// has something new, then "Start another group" and "Join with a code", or at five groups one
// plain line saying why there is no more. With one group nothing is drawn: the screens are as
// before. Pure: GroupSwitcher.tsx and GroupsSheet.tsx draw it.

import { canAddGroup, type MyGroup } from './on-screen';
import { GROUPS_COPY } from './strings';

/** The switcher shows only with two or more groups. */
export function showsSwitcher(groups: readonly MyGroup[]): boolean {
  return groups.length > 1;
}

export type SwitcherRow = Readonly<{
  id: string;
  name: string;
  onScreen: boolean;
  news: boolean;
  /** The words under the name: on screen, something new, both, or none. */
  summary: string | undefined;
}>;

/** The sheet's rows, in the person's order (the one joined first first). */
export function switcherRows(
  groups: readonly MyGroup[],
  onScreenId: string | null,
  news: (group: MyGroup) => boolean,
): readonly SwitcherRow[] {
  return groups.map((group) => {
    const onScreen = group.id === onScreenId;
    const hasNews = news(group);
    const words: readonly string[] = [
      ...(onScreen ? [GROUPS_COPY.onScreen] : []),
      ...(hasNews ? [GROUPS_COPY.news] : []),
    ];
    const summary = words.join(' · ');
    return {
      id: group.id,
      name: group.name,
      onScreen,
      news: hasNews,
      summary: summary || undefined,
    };
  });
}

/** Whether the switcher's own line carries the dot: news in a group not on screen. */
export function newsElsewhere(rows: readonly SwitcherRow[]): boolean {
  return rows.some((row) => row.news && !row.onScreen);
}

/** Start and join, or the line that says why not. */
export type AddOffer = Readonly<{ kind: 'offer' }> | Readonly<{ kind: 'full'; line: string }>;

export function addOffer(groups: readonly MyGroup[]): AddOffer {
  return canAddGroup(groups) ? { kind: 'offer' } : { kind: 'full', line: GROUPS_COPY.atMost };
}

/** The words that say which group a choice is about: only with several groups. */
export function groupNamed(several: boolean, name: string | undefined): string | null {
  return several && name !== undefined ? GROUPS_COPY.forGroup(name) : null;
}

/** Back from start or join: the Group place for a person already in a group, else the choice. */
export function backFromAdding(
  groups: readonly MyGroup[],
  startOrJoin: string,
  group: string,
): string {
  return groups.length > 0 ? group : startOrJoin;
}

/**
 * The group a code was for, after 409 already_in_group: the person's one group with the preview's
 * name, to offer to open; null when no group, or more than one, has that name.
 */
export function groupToOpen(
  groups: readonly MyGroup[],
  groupName: string | undefined,
): MyGroup | null {
  const named = groups.filter((group) => group.name === groupName);
  return named.length === 1 ? (named[0] ?? null) : null;
}
