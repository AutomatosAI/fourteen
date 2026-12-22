// A thing added to the group's list: what is sent, what is not, and what a refusal says.

import { describe, expect, it } from 'vitest';

import { ApiError } from '../../api/errors';
import { addableOf, addRefusalWords } from '../add';
import { GROUP_LIST_COPY } from '../strings';

describe('a thing added', () => {
  it('is tidied, with no amount sent as null', () => {
    expect(addableOf({ item: '  Milk ', amount: ' ', aisle: 'dairy_and_eggs' })).toEqual({
      kind: 'body',
      body: { aisle: 'dairy_and_eggs', item: 'Milk', amount: null },
    });
    expect(addableOf({ item: ' ', amount: '2', aisle: 'other' })).toEqual({ kind: 'empty' });
  });

  it('is not sent when it is too long, or words no phone would show', () => {
    const long = addableOf({ item: 'x'.repeat(61), amount: '', aisle: 'other' });
    expect(long).toEqual({ kind: 'refused', words: GROUP_LIST_COPY.invalid });
    const held = addableOf({ item: 'Have a beer tonight.', amount: '', aisle: 'other' });
    expect(held).toEqual({ kind: 'refused', words: GROUP_LIST_COPY.held });
  });

  it('says why the server would not take it', () => {
    const refused = (code: string) => new ApiError('conflict', { status: 409, code });
    expect(addRefusalWords(refused('list_full'))).toBe(GROUP_LIST_COPY.full);
    expect(addRefusalWords(refused('not_found'))).toBe(GROUP_LIST_COPY.gone);
    expect(addRefusalWords(new ApiError('network'))).not.toBe(GROUP_LIST_COPY.full);
  });
});
