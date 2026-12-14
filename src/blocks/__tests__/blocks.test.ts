// Blocking (US-120): the list, block and unblock as the contract names them, and a refusal's words.

import { describe, expect, it } from 'vitest';

import { API_ERROR_COPY } from '../../api/strings';
import { fakeServer, refused } from '../../onboarding/__tests__/fake-server';
import { block, BlocksSchema, readBlocks, unblock } from '../api';
import { BLOCK_COPY, BLOCK_REFUSALS } from '../strings';
import { blockRefusal } from '../words';

describe('blocks', () => {
  it('reads the people the person blocked who are in their group now', async () => {
    const body = { blocks: [{ memberId: 'm-2', displayName: 'Bob' }] };
    const server = fakeServer({ 'GET /v1/blocks': { status: 200, body } });
    expect(await readBlocks(server.client)).toEqual(body.blocks);
  });

  it('blocks and unblocks by memberId, with no body', async () => {
    const server = fakeServer({
      'PUT /v1/blocks/m-2': { status: 204 },
      'DELETE /v1/blocks/m-2': { status: 204 },
    });
    await block(server.client, 'm-2');
    await unblock(server.client, 'm-2');
    expect(server.calls()).toEqual(['PUT /v1/blocks/m-2', 'DELETE /v1/blocks/m-2']);
    expect(server.bodies()).toEqual([undefined, undefined]);
  });

  it('refuses a list entry with no name', () => {
    expect(BlocksSchema.safeParse({ blocks: [{ memberId: 'm-2' }] }).success).toBe(false);
  });

  it('words each refusal', async () => {
    const cases = [
      [refused(404, 'member_not_found'), BLOCK_REFUSALS.memberNotFound],
      [refused(404, 'no_group'), BLOCK_REFUSALS.noGroup],
      [refused(400, 'invalid_request'), API_ERROR_COPY.server],
    ] as const;
    for (const [answer, words] of cases) {
      const server = fakeServer({ 'PUT /v1/blocks/m-2': answer });
      const error = await block(server.client, 'm-2').catch((caught: unknown) => caught);
      expect(blockRefusal(error)).toBe(words);
    }
  });

  it('says what blocking does, and that the person is not told', () => {
    expect(BLOCK_COPY.confirmBody('Bob')).toBe(
      'Blocking hides Bob’s messages from you; they aren’t told.',
    );
  });
});
