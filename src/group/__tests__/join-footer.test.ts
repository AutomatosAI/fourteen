// Which footer the join step shows (join-footer.ts): Find the group, Join, or a new name after
// name_taken; and a refusal never follows the person to another code or group.

import { describe, expect, it } from 'vitest';

import { ApiError } from '../../api/errors';
import { joinFooter } from '../join-footer';

const TAKEN = new ApiError('conflict', { status: 409, code: 'name_taken' });
const FULL = new ApiError('conflict', { status: 409, code: 'group_full' });

describe('the join step’s footer', () => {
  it('Find the group until a group is found for the code', () => {
    expect(joinFooter({ looked: null, found: false, refused: null })).toEqual({
      kind: 'find',
      error: undefined,
    });
    expect(joinFooter({ looked: 'K7M2QX', found: false, refused: null }).kind).toBe('find');
  });

  it('Join once a group is found', () => {
    expect(joinFooter({ looked: 'K7M2QX', found: true, refused: null })).toEqual({
      kind: 'join',
      error: undefined,
    });
  });

  it('a new name when the join of the same code was refused as name_taken', () => {
    const refused = { code: 'K7M2QX', error: TAKEN };
    expect(joinFooter({ looked: 'K7M2QX', found: true, refused })).toEqual({
      kind: 'rename',
      error: TAKEN,
    });
  });

  it('another refusal for the same code keeps Join and says why', () => {
    const refused = { code: 'K7M2QX', error: FULL };
    expect(joinFooter({ looked: 'K7M2QX', found: true, refused })).toEqual({
      kind: 'join',
      error: FULL,
    });
  });

  it('a name_taken refusal does not follow the person to another group', () => {
    const refused = { code: 'K7M2QX', error: TAKEN };
    expect(joinFooter({ looked: 'P4R9HW', found: true, refused })).toEqual({
      kind: 'join',
      error: undefined,
    });
  });

  it('nor to an edited code not yet found', () => {
    const refused = { code: 'K7M2QX', error: TAKEN };
    expect(joinFooter({ looked: null, found: false, refused })).toEqual({
      kind: 'find',
      error: undefined,
    });
  });
});
