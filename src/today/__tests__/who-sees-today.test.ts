// What Today shows of who sees what (US-117): a friend whose `trained` is null (not sharing
// check-ins) is neither ticked nor dashed, and is no tick in the count; the week by day says who
// sees each row, by the person's switches (src/sharing/who-sees.ts decides each label).

import { describe, expect, it } from 'vitest';

import { whoSees } from '../../sharing/who-sees';
import { WEEK_COPY, WHO_SEES_COPY } from '../strings';
import { gridLabels, trainedCount, trainedMark } from '../week-view';
import { today } from './fixtures';

const person = (trained: boolean | null) => ({
  memberId: 'm-2',
  displayName: 'Bob',
  you: false,
  trained,
});

describe('a friend who does not share check-ins', () => {
  it('is read from Today’s answer as null, as the contract has it', () => {
    const read = today({ group: { trainedToday: [person(null), person(true)] } });
    expect(read.group.trainedToday.map((each) => each.trained)).toEqual([null, true]);
  });

  it('is drawn as neither ticked nor dashed: not sharing', () => {
    expect(trainedMark(person(true))).toBe('trained');
    expect(trainedMark(person(false))).toBe('notYet');
    expect(trainedMark(person(null))).toBe('notSharing');
  });

  it('is no tick in "Trained today"', () => {
    expect(trainedCount([person(null), person(true), person(false)])).toBe(1);
  });
});

describe('who sees the week by day', () => {
  const both = { checkIns: true, dryDays: true, tellOnCheckIn: true };
  const off = { checkIns: false, dryDays: true, tellOnCheckIn: true };
  const labelsFor = (doing: boolean, sharing: typeof both) =>
    gridLabels(
      doing,
      whoSees('today.week.days.dry', sharing),
      whoSees('today.week.days.session', sharing),
    );

  it('names each row when they differ: the dry row is only yours', () => {
    expect(labelsFor(true, both)).toEqual([
      { seen: 'you', what: WEEK_COPY.rowDry },
      { seen: 'group', what: WEEK_COPY.rowSession },
    ]);
  });

  it('says it once when both rows are only yours, or only the session row is drawn', () => {
    expect(labelsFor(true, off)).toEqual([{ seen: 'you' }]);
    expect(labelsFor(false, both)).toEqual([{ seen: 'group' }]);
    expect(labelsFor(false, off)).toEqual([{ seen: 'you' }]);
  });

  it('writes a row’s label as "Dry: Only you"', () => {
    expect(WHO_SEES_COPY.of(WEEK_COPY.rowDry, WHO_SEES_COPY.you)).toBe('Dry: Only you');
  });
});
