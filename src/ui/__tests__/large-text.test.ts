// Which of iOS's text sizes, as React Native reports them, are large ones.

import { describe, expect, it } from 'vitest';

import { isLargeText } from '../large-text';

describe('a large text size', () => {
  it('is an accessibility one, and none of the usual', () => {
    for (const fontScale of [0.82, 1, 1.23, 1.35]) expect(isLargeText(fontScale)).toBe(false);
    for (const fontScale of [1.79, 2.14, 2.64, 3.12, 3.57]) {
      expect(isLargeText(fontScale)).toBe(true);
    }
  });
});
