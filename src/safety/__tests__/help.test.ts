// The safety card's help (help.ts): the emergency number by the phone's region, the help line
// where the app has a checked one, and the worldwide directory for everyone; the alcohol line is
// the first run's own string.

import { afterEach, describe, expect, it, vi } from 'vitest';

import { ALCOHOL_LINE } from '../../welcome/strings';
import help from '../help.json';
import { helpFor, phoneLocale, phoneRegion, phoneZone, regionOf, regionOfZone } from '../help';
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

describe('the region from the time zone', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it.each(Object.entries(help.zones))('%s is %s', (zone, region) => {
    expect(regionOfZone(zone)).toBe(region);
    expect(phoneRegion(zone, '')).toBe(region);
  });

  it('maps Ireland, the UK, Portugal and the United States', () => {
    expect(regionOfZone('Europe/Dublin')).toBe('IE');
    expect(regionOfZone('Europe/London')).toBe('GB');
    expect(regionOfZone('Europe/Lisbon')).toBe('PT');
    expect(regionOfZone('Atlantic/Madeira')).toBe('PT');
    expect(regionOfZone('Atlantic/Azores')).toBe('PT');
    expect(regionOfZone('America/New_York')).toBe('US');
    expect(regionOfZone('America/Los_Angeles')).toBe('US');
    expect(regionOfZone('Pacific/Honolulu')).toBe('US');
  });

  it('every mapped region is one the help knows', () => {
    const known = new Set([
      ...Object.keys(help.emergency),
      ...Object.keys(help.helpLines),
      ...help.euRegions,
    ]);
    for (const region of Object.values(help.zones)) expect(known.has(region)).toBe(true);
  });

  it('an unmapped zone, or one that cannot be read, falls back to the language setting', () => {
    expect(regionOfZone('Europe/Brussels')).toBeNull();
    expect(regionOfZone('UTC')).toBeNull();
    expect(regionOfZone('constructor')).toBeNull();
    expect(phoneRegion('Europe/Brussels', 'nl-BE')).toBe('BE');
    expect(phoneRegion('', 'en-IE')).toBe('IE');
    expect(phoneRegion('', 'en')).toBeNull();
    expect(typeof phoneZone()).toBe('string');
  });

  it('a zone Intl cannot read is empty, and the language setting is read', () => {
    vi.spyOn(Intl, 'DateTimeFormat').mockImplementation(() => {
      throw new RangeError('no zone');
    });
    expect(phoneZone()).toBe('');
    expect(phoneRegion(phoneZone(), 'pt-PT')).toBe('PT');
  });

  it('a zone and a language that disagree: the zone wins', () => {
    expect(phoneRegion('Europe/Dublin', 'en-US')).toBe('IE');
    expect(helpFor(phoneRegion('Europe/Dublin', 'en-US')).emergency).toEqual(['112']);
    expect(helpFor(phoneRegion('Europe/Dublin', 'en-US')).line?.number).toBe('116 123');
    expect(phoneRegion('America/Chicago', 'en-GB')).toBe('US');
  });

  it('the worldwide directory is on every card', () => {
    for (const region of ['IE', 'GB', 'PT', 'US', 'FR', null]) {
      expect(helpFor(region).directory.address).toBe('https://findahelpline.com');
    }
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
