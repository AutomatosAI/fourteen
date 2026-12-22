// A group's dinners against the contract (docs/api.md, "A group's dinners"): the examples the
// server's own test reads (server/contract/group-dinners.json) are read by the app's schemas, and
// what the safety gate holds back is kept nowhere.

import { describe, expect, it } from 'vitest';

import examples from '../../../server/contract/group-dinners.json';
import { itemOf } from '../../chat/schemas';
import { eventWords } from '../../chat/words';
import { reportBody } from '../../reports/api';
import {
  DinnerTonightSchema,
  GroupDinnersSchema,
  ListItemAnswerSchema,
  type AddBody,
  type ShareBody,
  type TickBody,
} from '../schemas';

const HELD = 'Have a beer tonight.';
const { answer } = examples;

describe('a group’s dinners', () => {
  it('are read whole: the dinners, the list in its order, and who did what', () => {
    expect(GroupDinnersSchema.parse(answer)).toEqual({ kind: 'shared', ...answer });
  });

  it('held back, keep no word but the id a report names', () => {
    const [first, ...rest] = answer.content.nights;
    const nights = [{ ...first, recipe: { ...first?.recipe, title: HELD } }, ...rest];
    const read = GroupDinnersSchema.parse({ ...answer, content: { ...answer.content, nights } });
    expect(read).toEqual({ kind: 'held', id: answer.id });
  });

  it('leave out a thing someone added that is held back, and keep the rest', () => {
    const [first, ...rest] = answer.list;
    const read = GroupDinnersSchema.parse({ ...answer, list: [{ ...first, item: HELD }, ...rest] });
    expect(read.kind === 'shared' ? read.list : []).toEqual(rest);
  });

  it('answer a tick and an addition with the one line', () => {
    expect(ListItemAnswerSchema.parse(examples.item)).toEqual(examples.item.item);
    expect(ListItemAnswerSchema.safeParse({ item: { id: 'x' } }).success).toBe(false);
  });
});

describe('what the app sends', () => {
  it('is what the server takes', () => {
    const share: readonly ShareBody[] = [{ replace: false }, { replace: true }];
    expect(examples.share.good).toEqual(share);
    const tick: TickBody = { ticked: true, at: '2027-02-01T17:20:11.000Z' };
    expect(examples.tick.good).toContainEqual(tick);
    const add: AddBody = { aisle: 'other', item: 'Dishwasher tablets', amount: null };
    expect(examples.add.good).toContainEqual(add);
  });

  it('reports a week by its id', () => {
    const target = { kind: 'dinners', dinnersId: 'd-1' } as const;
    expect(reportBody({ target, reason: 'offensive', note: ' ' })).toEqual({
      target: { type: 'dinners', id: 'd-1' },
      reason: 'offensive',
    });
  });
});

describe('where they show elsewhere', () => {
  it('Today says tonight’s, or nothing when it is held back', () => {
    const tonight = examples.tonight.find((each) => each !== null);
    expect(DinnerTonightSchema.parse(tonight)).toEqual(tonight);
    expect(DinnerTonightSchema.parse({ ...tonight, title: HELD })).toBeNull();
  });

  it('the chat’s line says who shared', () => {
    const line = itemOf({
      kind: 'event',
      id: 'e-1',
      type: 'dinners_shared',
      data: examples.line,
      createdAt: '2027-02-01T18:30:00.000Z',
    });
    if (line?.kind !== 'event') throw new Error('not read');
    expect(eventWords(line)).toBe('Sam shared the week’s dinners.');
  });
});
