import { describe, expect, it } from 'vitest';

import { env } from '../../lib/env';
import { routes } from '../routes';
import { builtInServer, hostedServerFrom } from '../server';

describe('hostedServerFrom', () => {
  it("is Fourteen's server from the build value, without trailing slashes", () => {
    expect(hostedServerFrom({ serverUrl: 'https://api.example.test/' })).toEqual({
      apiUrl: 'https://api.example.test',
      source: 'hosted',
    });
  });

  it('is null when the build has no server address', () => {
    expect(hostedServerFrom({ serverUrl: '' })).toBeNull();
  });

  it('is frozen', () => {
    expect(Object.isFrozen(hostedServerFrom({ serverUrl: 'https://a.example' }))).toBe(true);
  });

  // Whatever the run's environment holds: blank on a developer's machine, a placeholder in CI.
  it("reads the build's own values for the built-in server", () => {
    expect(builtInServer()).toEqual(hostedServerFrom(env));
  });
});

describe('routes', () => {
  it("holds Fourteen's routes as {method, path}, every one under /v1/", () => {
    expect(routes).toEqual({ me: { method: 'GET', path: '/v1/me' } });
    for (const route of Object.values(routes)) expect(route.path.startsWith('/v1/')).toBe(true);
  });
});
