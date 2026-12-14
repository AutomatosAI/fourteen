// The words for a typed name (name-words.ts): the phone's own check, then the server's refusals,
// 409 name_taken with its own line, shared by the name step and a join that met a taken name.

import { describe, expect, it } from 'vitest';

import { ApiError, userMessage } from '../../api/errors';
import { nameRefusal, problemWords } from '../name-words';
import { NAME_COPY } from '../strings';
import { fakeServer, refused } from './fake-server';
import { saveName } from '../name';

describe('the words for a name', () => {
  it('says the phone’s own problem, or nothing', () => {
    expect(problemWords('empty')).toBe(NAME_COPY.empty);
    expect(problemWords('long')).toBe(NAME_COPY.long);
    expect(problemWords(null)).toBeUndefined();
  });

  it('says a taken name in its own words', async () => {
    const server = fakeServer({ 'PUT /v1/me/name': refused(409, 'name_taken') });
    const error = await saveName(server.client, 'Bob').catch((e: unknown) => e);
    expect(nameRefusal(error)).toBe('Someone in this group already uses that name. Pick another.');
  });

  it('reads invalid_request as the characters rule, and anything else in the taxonomy’s words', () => {
    expect(nameRefusal(new ApiError('server', { status: 400, code: 'invalid_request' }))).toBe(
      NAME_COPY.characters,
    );
    const offline = new ApiError('network');
    expect(nameRefusal(offline)).toBe(userMessage(offline));
  });
});
