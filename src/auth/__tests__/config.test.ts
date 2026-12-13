import { describe, expect, it } from 'vitest';

import { hostedSignInConfigured } from '../config';

const SERVER_URL = 'https://api.example.test';
const KEY = 'pk_test_abc';

describe('hostedSignInConfigured (KC2)', () => {
  it('is true only with both the server address and the Clerk key', () => {
    expect(hostedSignInConfigured({ serverUrl: SERVER_URL, clerkPublishableKey: KEY })).toBe(true);
  });

  it.each([
    ['no server address', { serverUrl: '', clerkPublishableKey: KEY }],
    ['no Clerk key', { serverUrl: SERVER_URL, clerkPublishableKey: '' }],
    ['neither', { serverUrl: '', clerkPublishableKey: '' }],
  ])('is false with %s', (_label, values) => {
    expect(hostedSignInConfigured(values)).toBe(false);
  });
});
