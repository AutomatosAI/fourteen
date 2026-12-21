// What an item's page shows of a read of the library (PRD-007 US-702): the item, that it is being read,
// the failure, or that the library no longer has it, though the phone may still hold it from before.

import { describe, expect, it } from 'vitest';

import { ApiError } from '../../../api/errors';
import { readOfLibrary } from '../../item';
import { LibraryItemAnswerSchema } from '../schemas';
import { libraryRecipe } from './fixtures';

const ITEM = LibraryItemAnswerSchema.parse({ item: libraryRecipe() });
const FOUND = { kind: 'library', item: ITEM };
const GONE = new ApiError('not_found', { status: 404 });
const OFFLINE = new ApiError('network');

describe('an item read from the library', () => {
  it('is being read, then there', () => {
    expect(readOfLibrary(undefined, null)).toEqual({ found: null, error: null, loading: true });
    expect(readOfLibrary(ITEM, null)).toEqual({ found: FOUND, error: null, loading: false });
  });

  it('is a failure to try again when there is nothing to show, and the one held when there is', () => {
    expect(readOfLibrary(undefined, OFFLINE)).toEqual({
      found: null,
      error: OFFLINE,
      loading: false,
    });
    expect(readOfLibrary(ITEM, OFFLINE)).toMatchObject({ found: FOUND, loading: false });
  });

  it('is gone once the library says so, held from before or not', () => {
    for (const held of [undefined, ITEM]) {
      expect(readOfLibrary(held, GONE)).toEqual({ found: null, error: null, loading: false });
    }
  });
});
