// The safety card's help (help.ts): the emergency number by the phone's region, the help line
// where the app has a checked one, and the worldwide directory for everyone; the alcohol line is
// the first run's own string.

import { describe, expect, it } from 'vitest';

import { ALCOHOL_LINE } from '../../welcome/strings';
import { helpFor, phoneLocale, regionOf } from '../help';
import { SAFETY_COPY } from '../strings';

describe('the region', () => {
  it('reads the region from a locale, and none from a bare language', () => {
    expect(regionOf('en-IE')).toBe('IE');
    expect(regionOf('pt_PT')).toBe('PT');
    expect(regionOf('zh-Hant-TW')).toBe('TW');
    expect(regionOf('en')).toBeNull();
    expect(regionOf('')).toBeNull();
    expect(typeof phoneLocale()).toBe('string');
  });
});

describe('the numbers', () => {
  it('112 in the EU, 999 or 112 in the UK, 911 in the US and Canada', () => {
    expect(helpFor('IE').emergency).toEqual(['112']);
    expect(helpFor('PT').emergency).toEqual(['112']);
    expect(helpFor('DE').emergency).toEqual(['112']);
    expect(helpFor('GB').emergency).toEqual(['999', '112']);
    expect(helpFor('US').emergency).toEqual(['911']);
    expect(helpFor('CA').emergency).toEqual(['911']);
  });

  it('anywhere else, or no region: the local emergency number in words', () => {
    expect(helpFor('AU').emergency).toEqual([]);
    expect(helpFor(null).emergency).toEqual([]);
    expect(helpFor('eu').emergency).toEqual([]);
    expect(SAFETY_COPY.emergency([])).toBe(
      'If you’re in danger, call your local emergency number.',
    );
    expect(SAFETY_COPY.emergency(['999', '112'])).toBe('If you’re in danger, call 999 or 112.');
  });

  it('a help line for Ireland, the UK, Portugal and the US; the directory for everyone', () => {
    expect(helpFor('IE').line?.number).toBe('116 123');
    expect(helpFor('GB').line?.number).toBe('116 123');
    expect(helpFor('PT').line?.number).toBe('808 24 24 24');
    expect(helpFor('US').line?.number).toBe('988');
    expect(helpFor('FR').line).toBeNull();
    expect(helpFor(null).directory.address).toBe('https://findahelpline.com');
  });
});

describe('the withdrawal card', () => {
  it('uses the first run’s alcohol line, word for word', () => {
    expect(SAFETY_COPY.alcohol).toBe(ALCOHOL_LINE);
  });
});
