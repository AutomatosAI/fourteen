// A group's dinners as they are drawn (PRD-009 US-904). The list is the server's `list`, never
// `content.shopping`: an aisle at a time in the order a shop is walked, and in an aisle as the server
// gave it. Who may take a thing off or take the dinners back is the contract's. Pure.

import { LIVE_POLL_MS, POLL_MS } from '../chat/poll';
import { AISLES, itemWords, type Aisle } from '../dinners/content';
import type { Weeks } from '../dinners/week';
import type { MemberRef } from '../group/member-ref';
import { overlaid, type WaitingTick } from './outbox';
import type { GroupDinners, ListItem } from './schemas';
import { GROUP_LIST_COPY, GROUP_DINNERS_CARD_COPY } from './strings';

export type Aisled = Readonly<{ aisle: Aisle; items: readonly ListItem[] }>;

export function aislesOf(list: readonly ListItem[]): readonly Aisled[] {
  return AISLES.flatMap((aisle) => {
    const items = list.filter((each) => each.aisle === aisle);
    return items.length === 0 ? [] : [{ aisle, items }];
  });
}

export const tickedIn = (list: readonly ListItem[]) =>
  list.filter((each) => each.ticked !== null).length;

/** `shared`: the person shared the dinners; `owner`: they own the group. */
export type Standing = Readonly<{ shared: boolean; owner: boolean }>;

/** Something added: by the one who added it, the sharer or the owner. A dinners' own line never. */
export function mayTakeOff(item: ListItem, standing: Standing): boolean {
  return item.addedBy !== null && (item.addedBy.you || standing.shared || standing.owner);
}

export function mayTakeBack(by: MemberRef, owner: boolean): boolean {
  return by.you || owner;
}

/** Something here is another's: the dinners, or a line. */
export function mayReport(by: MemberRef, list: readonly ListItem[]): boolean {
  return !by.you || list.some((each) => each.addedBy !== null && !each.addedBy.you);
}

/** A row for VoiceOver: the thing, who ticked it, and that it has not gone yet. */
export function rowLabel(item: ListItem, waiting: boolean): string {
  const words = itemWords(item);
  const { ticked } = item;
  const who = ticked === null ? null : ticked.member;
  const said =
    ticked === null
      ? words
      : who === null
        ? GROUP_LIST_COPY.ticked(words)
        : GROUP_LIST_COPY.tickedBy(words, who.you ? GROUP_LIST_COPY.you : who.displayName);
  return waiting ? GROUP_LIST_COPY.waiting(said) : said;
}

/** The dinners with one line as the server now holds it. */
export function withItem(dinners: GroupDinners, item: ListItem): GroupDinners {
  if (dinners.kind !== 'shared') return dinners;
  const there = dinners.list.some((each) => each.id === item.id);
  const list = there
    ? dinners.list.map((each) => (each.id === item.id ? item : each))
    : [...dinners.list, item];
  return { ...dinners, list };
}

export function withoutItem(dinners: GroupDinners, itemId: string): GroupDinners {
  if (dinners.kind !== 'shared') return dinners;
  return { ...dinners, list: dinners.list.filter((each) => each.id !== itemId) };
}

/** The dinners with the ticks that wait on this phone laid over their list, as the list is drawn. */
export function withWaitingTicks(
  dinners: GroupDinners | undefined,
  waiting: ReadonlyMap<string, WaitingTick>,
): GroupDinners | undefined {
  if (dinners?.kind !== 'shared') return dinners;
  return { ...dinners, list: [...overlaid(dinners.list, waiting, null)] };
}

/** The Group place's line, or null with nothing to show. */
export function cardOf(dinners: GroupDinners): string | null {
  if (dinners.kind !== 'shared') return null;
  const { by, list } = dinners;
  const who = by.you ? GROUP_LIST_COPY.you : by.displayName;
  return GROUP_DINNERS_CARD_COPY.line(who, tickedIn(list), list.length);
}

export type PlaceWeek = Readonly<{
  week: string;
  title: string;
  /** Undefined while the week is not read yet. */
  dinners: GroupDinners | undefined;
}>;

/** The one row the Group place gives the dinners, over the chat: the first week that has some. */
export function placeRowOf(
  weeks: readonly PlaceWeek[],
): Readonly<{ week: string; title: string; summary: string }> | null {
  for (const { week, title, dinners } of weeks) {
    const summary = dinners === undefined ? null : cardOf(dinners);
    if (summary !== null) return { week, title, summary };
  }
  return null;
}

/** How often the week on screen is read, false for not at all: as the chat reads its timeline. */
export function readEvery(onScreen: boolean, streamUp: boolean): number | false {
  if (!onScreen) return false;
  return streamUp ? LIVE_POLL_MS : POLL_MS;
}

/** Dinners are planned for this week or the next one only. */
export function mayPlan(week: string, { current, next }: Weeks): boolean {
  return week === current || week === next;
}
