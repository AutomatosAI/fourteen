// A text field's caret and selection on iOS (selection.ts): one colour, the accent as a mark (the
// caret is a graphic). iOS washes the selected words with it by itself.

import { describe, expect, it } from 'vitest';

import { tokensFor } from '../../styles/tokens';
import { selectionProps } from '../selection';

describe("a text field's caret and selection on iOS", () => {
  it('is the accent, and nothing else is set, in both schemes', () => {
    for (const scheme of ['light', 'dark'] as const) {
      const { colours } = tokensFor('fourteen', scheme);
      expect(selectionProps(colours)).toEqual({ selectionColor: colours.accent });
    }
  });
});
