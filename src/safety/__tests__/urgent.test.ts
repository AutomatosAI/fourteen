// The urgent card's words (PRD-003 US-304; docs/safety.md, Urgent): get medical help now, and the
// region's emergency number, or the local one when the app cannot tell; and a private turn that
// trips is not sent and shows the card, as the other topics do.

import { describe, expect, it } from 'vitest';

import { createTurns } from '../../coaches/turns';
import { memoryStorage } from '../../storage/encrypted-storage';
import { helpFor } from '../help';
import { SAFETY_COPY, SAFETY_TITLE } from '../strings';

describe('the urgent card', () => {
  it('says to get medical help now, with the region’s emergency number', () => {
    expect(SAFETY_TITLE.urgent).toBe('Get medical help now');
    expect(SAFETY_COPY.urgentEmergency(helpFor('GB').emergency)).toBe(
      'If it’s an emergency, call 999 or 112.',
    );
    expect(SAFETY_COPY.urgentEmergency(helpFor('IE').emergency)).toBe(
      'If it’s an emergency, call 112.',
    );
    expect(SAFETY_COPY.urgentEmergency(helpFor(null).emergency)).toBe(
      'If it’s an emergency, call your local emergency number.',
    );
  });

  it('is never written by a model: no AI words in it', () => {
    expect(`${SAFETY_COPY.urgentTitle} ${SAFETY_COPY.urgentBody}`).not.toMatch(/\bAI\b/);
  });
});

describe('a private turn that trips urgent', () => {
  it('is not sent, and the card shows in its place', async () => {
    const turns = createTurns({ store: memoryStorage(), now: () => new Date(0) });
    let opened = false;
    const result = await turns.send({
      coach: 'trainer',
      personId: 'p-1',
      text: 'I get chest pain when I run',
      open: () => {
        opened = true;
        return Promise.reject(new Error('never'));
      },
      live: () => true,
    });
    expect(result).toEqual({ kind: 'screened', topic: 'urgent' });
    expect(opened).toBe(false);
    expect(turns.turn('trainer').passing).toMatchObject([{ kind: 'safety', topic: 'urgent' }]);
  });
});
