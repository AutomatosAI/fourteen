// The shared pieces of English (words.ts).

import { describe, expect, it } from 'vitest';

import { initialOf, listInWords } from '../words';

describe('a list in words', () => {
  it('reads right for none, one, two and many', () => {
    expect(listInWords([])).toBe('');
    expect(listInWords(['Tom'])).toBe('Tom');
    expect(listInWords(['Tom', 'Bob'])).toBe('Tom and Bob');
    expect(listInWords(['Tom', 'Bob', 'Sean', 'Declan'])).toBe('Tom, Bob, Sean and Declan');
  });
});

describe('a name’s initial', () => {
  it('is the first character a person would see, in capitals', () => {
    expect(initialOf('Tom')).toBe('T');
    expect(initialOf('  sean ')).toBe('S');
    expect(initialOf(`e${String.fromCodePoint(0x301)}lan`)).toBe('É');
    expect(initialOf('Δημήτρης')).toBe('Δ');
    expect(initialOf('李雷')).toBe('李');
    expect(initialOf('')).toBe('');
  });
});
