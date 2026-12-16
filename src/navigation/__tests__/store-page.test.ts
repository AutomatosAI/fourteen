// The one address from the server the app opens (links-out.ts storePageOf; the offer card, PRD-003
// US-306): https, on the phone's own store's host and nowhere else, a plain path and query only.

import { describe, expect, it } from 'vitest';

import { storePageOf } from '../links-out';
import { offerLinkOf } from '../../way-out/offer';

const APPLE = 'https://apps.apple.com/gb/app/the-other-app/id1234567890';
const GOOGLE = 'https://play.google.com/store/apps/details?id=com.example.other';

describe('a store page', () => {
  it('takes the phone’s own store', () => {
    expect(storePageOf(APPLE, 'ios')).toBe(APPLE);
    expect(storePageOf(GOOGLE, 'android')).toBe(GOOGLE);
  });

  it('refuses the other store’s page on this phone', () => {
    expect(storePageOf(GOOGLE, 'ios')).toBeNull();
    expect(storePageOf(APPLE, 'android')).toBeNull();
  });

  it.each([
    null,
    '',
    'http://apps.apple.com/app/id1',
    'https://apps.apple.com.example.com/app/id1',
    'https://apps.apple.com@example.com/app/id1',
    'https://apps.apple.com:8443/app/id1',
    'https://apps.apple.com',
    'https://apps.apple.com/app/id1#x',
    'https://apps.apple.com/app/id 1',
    'javascript:alert(1)//https://apps.apple.com/',
    'https://evil.example/https://apps.apple.com/',
    `https://apps.apple.com/${'a'.repeat(600)}`,
  ])('refuses %j', (address) => {
    expect(storePageOf(address, 'ios')).toBeNull();
  });
});

describe('the offer as this phone opens it', () => {
  const offer = { name: 'The other app', iosUrl: APPLE, androidUrl: null };

  it('names the app and its page for this phone', () => {
    expect(offerLinkOf(offer, 'ios')).toEqual({ name: 'The other app', address: APPLE });
  });

  it('is nothing without an offer, or without a page for this phone', () => {
    expect(offerLinkOf(null, 'ios')).toBeNull();
    expect(offerLinkOf(offer, 'android')).toBeNull();
    expect(offerLinkOf({ ...offer, iosUrl: 'https://example.com/x' }, 'ios')).toBeNull();
  });
});
