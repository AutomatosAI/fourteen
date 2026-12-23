// The group's one list as it is drawn, who may take what off, and what the cards say.

import { describe, expect, it } from 'vitest';

import examples from '../../../server/contract/group-dinners.json';
import { LIVE_POLL_MS, POLL_MS } from '../../chat/poll';
import { GroupDinnersSchema, type ListItem } from '../schemas';
import {
  aislesOf,
  cardOf,
  mayReport,
  mayTakeBack,
  mayTakeOff,
  mayPlan,
  placeRowOf,
  readEvery,
  rowLabel,
  withItem,
  withWaitingTicks,
} from '../view';

const read = GroupDinnersSchema.parse(examples.answer);
if (read.kind !== 'shared') throw new Error('not read');
const { list, by } = read;
const byId = (end: string) => list.find((each) => each.id.endsWith(end)) as ListItem;

describe('the group’s list', () => {
  it('is drawn from the list, an aisle at a time in the order a shop is walked', () => {
    expect(aislesOf(list).map((each) => each.aisle)).toEqual([
      'veg_and_fruit',
      'meat_and_fish',
      'dairy_and_eggs',
      'bakery',
      'tins_and_jars',
      'other',
    ]);
    const added = { ...byId('31'), id: 'x', item: 'Leeks' };
    expect(aislesOf([...list, added])[0]?.items.map((each) => each.item)).toEqual([
      'red onions',
      'Leeks',
    ]);
  });

  it('lets the one who added a thing take it off, and the sharer and the owner any', () => {
    const none = { shared: false, owner: false };
    expect(mayTakeOff(byId('33'), none)).toBe(true);
    expect(mayTakeOff(byId('36'), none)).toBe(false);
    expect(mayTakeOff(byId('36'), { ...none, owner: true })).toBe(true);
    expect(mayTakeOff(byId('36'), { ...none, shared: true })).toBe(true);
    expect(mayTakeOff(byId('31'), { shared: true, owner: true })).toBe(false);
  });

  it('lets the sharer and the owner take the dinners back', () => {
    expect(mayTakeBack(by, false)).toBe(false);
    expect(mayTakeBack(by, true)).toBe(true);
    expect(mayTakeBack({ ...by, you: true }, false)).toBe(true);
  });

  it('offers a report of another’s dinners, or of a line another added', () => {
    expect(mayReport(by, list)).toBe(true);
    const you = { ...by, you: true };
    expect(mayReport(you, list)).toBe(true);
    expect(mayReport(you, [byId('31'), byId('33')])).toBe(false);
  });

  it('says in words who ticked a thing', () => {
    expect(rowLabel(byId('31'), false)).toBe('2 red onions, ticked by Tom');
    expect(rowLabel(byId('32'), false)).toBe('8 chicken thighs, ticked');
    expect(rowLabel(byId('36'), true)).toBe('Dishwasher tablets, ticked by you, waiting to send');
    expect(rowLabel(byId('34'), false)).toBe('8 wraps');
  });

  it('puts an answered line in its place, and a new one at the end', () => {
    const changed = { ...byId('31'), ticked: null };
    const after = withItem(read, changed);
    expect(after.kind === 'shared' ? after.list[0] : null).toEqual(changed);
    const added = { ...changed, id: 'x' };
    const more = withItem(read, added);
    expect(more.kind === 'shared' ? more.list.at(-1) : null).toEqual(added);
    expect(withItem({ kind: 'none' }, added)).toEqual({ kind: 'none' });
  });

  it('says on the Group place whose week it is and how far the list has got', () => {
    expect(cardOf(read)).toBe('Shared by Sam · 3 of 6 ticked');
    expect(cardOf({ ...read, by: { ...by, you: true } })).toBe('Shared by you · 3 of 6 ticked');
    expect(cardOf({ kind: 'none' })).toBeNull();
    expect(cardOf({ kind: 'held', id: 'd-1' })).toBeNull();
  });

  it('counts the ticks that wait on this phone, as the list draws them', () => {
    const open = list.find((each) => each.ticked === null) as ListItem;
    const done = list.find((each) => each.ticked !== null) as ListItem;
    const tick = (item: ListItem, ticked: boolean) =>
      [
        item.id,
        {
          owner: 'o',
          groupId: 'g',
          week: '2027-02-01',
          itemId: item.id,
          ticked,
          at: '2027-02-28T10:00:00.000Z',
        },
      ] as const;
    const card = (...ticks: readonly ReturnType<typeof tick>[]) =>
      cardOf(withWaitingTicks(read, new Map(ticks)) ?? read);
    expect(card(tick(open, true))).toBe('Shared by Sam · 4 of 6 ticked');
    expect(card(tick(done, false))).toBe('Shared by Sam · 2 of 6 ticked');
    expect(card()).toBe('Shared by Sam · 3 of 6 ticked');
    expect(withWaitingTicks(undefined, new Map())).toBeUndefined();
    expect(withWaitingTicks({ kind: 'none' }, new Map())).toEqual({ kind: 'none' });
  });

  it('takes one row above the chat: this week’s, or next week’s when this week has none', () => {
    const current = { week: '2027-02-01', title: 'This week’s dinners', dinners: read };
    const next = { week: '2027-02-08', title: 'Next week’s dinners', dinners: read };
    expect(placeRowOf([current, next])).toMatchObject({ week: '2027-02-01' });
    expect(placeRowOf([{ ...current, dinners: { kind: 'none' } }, next])).toEqual({
      week: '2027-02-08',
      title: 'Next week’s dinners',
      summary: 'Shared by Sam · 3 of 6 ticked',
    });
    expect(placeRowOf([{ ...current, dinners: undefined }])).toBeNull();
  });
});

describe('the week on screen', () => {
  it('is read every five seconds with no stream, once a minute with one, not off screen', () => {
    expect(POLL_MS).toBe(5000);
    expect(readEvery(true, false)).toBe(POLL_MS);
    expect(readEvery(true, true)).toBe(LIVE_POLL_MS);
    expect(readEvery(false, false)).toBe(false);
    expect(readEvery(false, true)).toBe(false);
  });

  it('offers to plan this week or next, never a week that has passed', () => {
    const weeks = { current: '2027-02-08', next: '2027-02-15' };
    expect(mayPlan('2027-02-08', weeks)).toBe(true);
    expect(mayPlan('2027-02-15', weeks)).toBe(true);
    expect(mayPlan('2027-02-01', weeks)).toBe(false);
  });
});
