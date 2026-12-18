// A rival's line or bar is seen on a card in every look, light and dark (seen-on.ts), and the five
// fills a name can have stay five colours.

import { describe, expect, it } from 'vitest';

import { contrastRatio } from '../../core/web/lib/look-kit/contrast';
import { CONTRAST_PALETTES } from '../../release/__tests__/settings/contrast';
import { AVATAR_ROLES, LOOK_ROLES, tokensFor } from '../../styles/tokens';
import { MARK_CONTRAST } from '../../ui/accent';
import { seenOn } from '../seen-on';

const RIVALS = AVATAR_ROLES.filter((role) => role !== 'avatar3');

describe('a rival’s colour on a chart', () => {
  it.each(CONTRAST_PALETTES.map((tokens) => [`${tokens.look} ${tokens.scheme}`, tokens] as const))(
    'is seen on a card, and no two are one colour: %s',
    (_, { colours, look, scheme }) => {
      const roles = LOOK_ROLES[look][scheme];
      const drawn = RIVALS.map((role) => seenOn(roles[role], colours.foreground, colours.card));
      for (const colour of drawn)
        expect(contrastRatio(colour, colours.card)).toBeGreaterThanOrEqual(MARK_CONTRAST);
      expect(new Set(drawn).size).toBe(RIVALS.length);
    },
  );

  it('leaves a fill that is seen as it is, and falls back to the ink', () => {
    const { foreground, card } = tokensFor('classic', 'light').colours;
    expect(seenOn(foreground, card, card)).toBe(foreground);
    expect(seenOn(card, card, card)).toBe(card);
  });
});
