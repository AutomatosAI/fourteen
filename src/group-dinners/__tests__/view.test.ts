// The group's one list as it is drawn, who may take what off, and what the cards say.

import { describe, expect, it } from 'vitest';

import examples from '../../../server/contract/group-dinners.json';
import { GroupDinnersSchema, type ListItem } from '../schemas';
import { aislesOf, cardOf, mayReport, mayTakeBack, mayTakeOff, rowLabel, withItem } from '../view';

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
});
