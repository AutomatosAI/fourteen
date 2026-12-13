import { describe, expect, it } from 'vitest';

import { AUTHORIZATION_HEADER, buildAuthHeaders, resolveToken } from '../auth-headers';
import { ApiError } from '../errors';

describe('buildAuthHeaders', () => {
  it('gives the bearer, and nothing else', () => {
    expect(buildAuthHeaders('jwt.token')).toEqual({
      [AUTHORIZATION_HEADER]: 'Bearer jwt.token',
    });
    expect(AUTHORIZATION_HEADER).toBe('Authorization');
  });

  it('gives none when signed out', () => {
    expect(buildAuthHeaders(null)).toEqual({});
    expect(buildAuthHeaders('')).toEqual({});
  });

  it('refuses a token with a space, CR or LF', () => {
    for (const token of ['two words', 'a\r\nX-Injected: 1', 'tab\there']) {
      expect(() => buildAuthHeaders(token)).toThrow(ApiError);
    }
  });
});

describe('resolveToken', () => {
  it('gives what the provider gives', async () => {
    await expect(resolveToken(async () => 'tok')).resolves.toBe('tok');
    await expect(resolveToken(async () => null)).resolves.toBeNull();
  });

  it('keeps an ApiError from the provider and wraps anything else as network', async () => {
    await expect(resolveToken(() => Promise.reject(new ApiError('auth')))).rejects.toMatchObject({
      kind: 'auth',
    });
    await expect(resolveToken(() => Promise.reject(new Error('offline')))).rejects.toMatchObject({
      kind: 'network',
    });
  });
});
