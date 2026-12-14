// The person's own change (percent.ts): one decimal, half away from zero, a real minus sign; and
// what a typed weight may be.

import { describe, expect, it } from 'vitest';

import { percentChange, percentWords, sinceWords, typedKg, typedProblem } from '../percent';

describe('the change since the start', () => {
  it('is worked out to one decimal', () => {
    expect(percentChange(87.3, 85.7)).toBe(-1.8);
    expect(percentChange(80, 80.3)).toBe(0.4);
  });

  it('rounds half away from zero, as the decimal it is', () => {
    expect(percentChange(200, 201.1)).toBe(0.6);
    expect(percentChange(200, 198.9)).toBe(-0.6);
    expect(percentChange(100, 100.04)).toBe(0);
  });

  it('is no change, never minus nothing', () => {
    expect(Object.is(percentChange(100, 99.96), 0)).toBe(true);
  });

  it('is nothing without both values', () => {
    expect(percentChange(null, 85)).toBeNull();
    expect(percentChange(85, null)).toBeNull();
  });

  it('reads "−1.8%", "+0.4%" and "0.0%"', () => {
    expect(percentWords(-1.8)).toBe('−1.8%');
    expect(percentWords(0.4)).toBe('+0.4%');
    expect(percentWords(0)).toBe('0.0%');
  });

  it('names the season’s first day', () => {
    expect(sinceWords('2027-01-01')).toBe('Weight since 1 Jan');
  });
});

describe('a typed weight', () => {
  it('takes kilograms with one decimal, a point or a comma', () => {
    expect(typedKg('82.4')).toBe(82.4);
    expect(typedKg(' 82,4 ')).toBe(82.4);
    expect(typedKg('82')).toBe(82);
  });

  it('says what is wrong', () => {
    expect(typedProblem('')).toBe('empty');
    expect(typedProblem('82.45')).toBe('notANumber');
    expect(typedProblem('eighty')).toBe('notANumber');
    expect(typedProblem('8.2')).toBe('outOfRange');
    expect(typedProblem('301')).toBe('outOfRange');
    expect(typedKg('301')).toBeNull();
  });
});
