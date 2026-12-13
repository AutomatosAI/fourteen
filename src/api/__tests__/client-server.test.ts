// The server a client is made over (createApiClient): a plain https origin, whoever built it; plain
// http only in a development build, and there only to this machine or a local network (host-text.ts
// httpAllowedTo), as src/lib/env.ts reads the build's address. The template also took http to a
// home network in any build, for a paired self-hosted server; Fourteen has no pairing. The one
// client's other rules: client.test.ts.

import { afterEach, describe, expect, it, vi } from 'vitest';

import { createApiClient } from '../client';
import { SERVER, fakeTransport, reply } from './fake-transport';

describe('the server a client is made over', () => {
  const made = (apiUrl: string) => () =>
    createApiClient({
      server: { apiUrl, source: 'hosted' },
      getToken: async () => null,
      transport: fakeTransport(() => reply(204)),
    });

  it('must be a plain origin, whoever built it: a hand-built one is refused before anything is sent', () => {
    for (const apiUrl of [
      'https://api.example.test/api',
      'https://user@api.example.test',
      'https://api.example.test?x=1',
      'https://API.example.test',
      'javascript:alert(1)',
      'https://0x7f.1',
      '',
    ]) {
      expect(made(apiUrl), apiUrl).toThrow(TypeError);
    }
  });

  it('takes the origins hostedServerFrom gives', () => {
    for (const apiUrl of [SERVER.apiUrl, 'https://192.168.1.20:8443', 'https://[::1]:8443']) {
      expect(made(apiUrl), apiUrl).not.toThrow();
    }
  });

  it('refuses plain http to a public name, a public quad or a look-alike, whoever built it', () => {
    for (const apiUrl of [
      'http://api.example.test',
      'http://52.95.110.1:8000',
      'http://100.64.1.1',
      'http://169.254.169.254',
      'http://192.168.1.20.example.test',
      'http://nas.local.example.test',
      'http://nas',
      'http://[fd00::1]:8000',
      // the phone itself: loopback http is a development build's only, and a test run is not one
      'http://localhost:8000',
      'http://127.0.0.1:8000',
    ]) {
      expect(made(apiUrl), apiUrl).toThrow(TypeError);
    }
  });

  it('refuses plain http even to a local network outside a development build (a test run is not one)', () => {
    for (const apiUrl of [
      'http://192.168.1.20:8000',
      'http://10.0.0.2',
      'http://studio.local:8000',
    ]) {
      expect(made(apiUrl), apiUrl).toThrow(/plain https origin/);
    }
  });

  it('takes https to any plain origin, as before', () => {
    for (const apiUrl of [
      'https://api.example.test',
      'https://52.95.110.1',
      'https://192.168.1.20:8443',
      'https://automatos.local',
      'https://localhost:8443',
      'https://[2600::1]',
    ]) {
      expect(made(apiUrl), apiUrl).not.toThrow();
    }
  });
});

describe('in a development build', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.resetModules();
  });

  async function devClient(apiUrl: string) {
    vi.resetModules();
    vi.stubGlobal('__DEV__', true);
    const { createApiClient: create } = await import('../client');
    return () =>
      create({
        server: { apiUrl, source: 'hosted' },
        getToken: async () => null,
        transport: fakeTransport(() => reply(204)),
      });
  }

  it('takes plain http to this machine or a local network', async () => {
    for (const apiUrl of [
      'http://localhost:8000',
      'http://127.0.0.1:8000',
      'http://192.168.1.20:8000',
      'http://studio.local:8000',
    ]) {
      expect(await devClient(apiUrl), apiUrl).not.toThrow();
    }
  });

  it('still refuses plain http to a public name', async () => {
    expect(await devClient('http://api.example.test')).toThrow(TypeError);
  });
});
