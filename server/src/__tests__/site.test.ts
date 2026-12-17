// The public website (site/): the page and its files are open to anyone, sent behind a policy that
// loads nothing from anywhere else, limited per address on their own count, and whole: every file
// the page, its styles and its scripts name is there, and every place it links to on this server.

import { readdirSync, readFileSync } from 'node:fs';
import { dirname, posix } from 'node:path';
import { brotliDecompressSync } from 'node:zlib';

import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { LEGAL_PATHS } from '../legal/words.js';
import { JOIN_URL, SITE_CSP, SITE_DIR, siteFiles } from '../routes/site.js';
import { harness } from './support/harness.js';
import { testDb, type TestDb } from './support/pglite-db.js';

const ORIGIN = 'https://fourteen.test';
const files = siteFiles(ORIGIN);
const paths = files.map((file) => file.path);
const textOf = (path: string): string => files.find((file) => file.path === path)?.body.toString('utf8') ?? '';
const page = textOf('/');
const matches = (text: string, pattern: RegExp): string[] => [...text.matchAll(pattern)].map((match) => match[1] ?? '');

let db: TestDb;

beforeAll(async () => {
  db = await testDb();
});
afterAll(() => db.close());

describe('GET / and its files', () => {
  it('answers the page with no sign-in, behind a policy that loads nothing from elsewhere', async () => {
    const h = await harness(db);
    const answer = await h.request({ method: 'GET', url: '/' });
    expect(answer.statusCode).toBe(200);
    expect(answer.headers['content-type']).toBe('text/html; charset=utf-8');
    expect(answer.headers['content-security-policy']).toBe(SITE_CSP);
    expect(SITE_CSP).toMatch(/^default-src 'none'; /);
    expect(SITE_CSP).not.toMatch(/unsafe|http|\*/);
    expect(answer.headers['x-frame-options']).toBe('DENY');
    expect(answer.headers['set-cookie']).toBeUndefined();
    expect(answer.payload).toContain('<h1>Get fit with your mates.</h1>');
    expect(answer.payload).toContain(`<link rel="canonical" href="${h.deps.inviteLinkBase}/">`);
    expect(answer.payload).toContain(`href="${JOIN_URL}"`);
    expect(answer.payload).not.toContain('__');
  });

  it('answers every file in the folder under its own path, with its type', async () => {
    const h = await harness(db);
    const onDisk = readdirSync(SITE_DIR, { recursive: true, withFileTypes: true }).filter((entry) => entry.isFile());
    expect(files).toHaveLength(onDisk.length);
    for (const file of files) {
      const answer = await h.request({ method: 'GET', url: file.path });
      expect([file.path, answer.statusCode, answer.headers['content-type']]).toEqual([file.path, 200, file.kind.type]);
      expect(answer.headers['x-content-type-options']).toBe('nosniff');
    }
  });

  it('sends text small to a browser that takes it, and plain to one that does not', async () => {
    const h = await harness(db);
    const small = await h.request({ method: 'GET', url: '/css/base.css', headers: { 'accept-encoding': 'gzip, br' } });
    expect(small.headers['content-encoding']).toBe('br');
    expect(brotliDecompressSync(small.rawPayload).toString('utf8')).toBe(textOf('/css/base.css'));
    const plain = await h.request({ method: 'GET', url: '/css/base.css' });
    expect(plain.headers['content-encoding']).toBeUndefined();
    expect(plain.payload).toBe(textOf('/css/base.css'));
    expect(plain.headers.vary).toBe('Accept-Encoding');
    expect(plain.headers.etag).not.toBe(small.headers.etag);
  });

  it('answers 304 to a browser that already holds the file', async () => {
    const h = await harness(db);
    const first = await h.request({ method: 'GET', url: '/' });
    const again = await h.request({ method: 'GET', url: '/', headers: { 'if-none-match': String(first.headers.etag) } });
    expect([again.statusCode, again.payload]).toEqual([304, '']);
  });

  it('serves nothing that is not in the folder', async () => {
    const h = await harness(db);
    for (const url of ['/index.html', '/site/index.html', '/css', '/css/../package.json', '/%2e%2e/package.json', '/js/none.js']) {
      expect([url, (await h.request({ method: 'GET', url })).statusCode]).toEqual([url, 404]);
    }
  });

  it('is limited per address on a count of its own', async () => {
    const h = await harness(db, { tuning: { sitePerWindow: 2, addressPerWindow: 1 } });
    const statuses = [];
    for (const url of ['/', '/css/base.css', '/js/main.js', '/privacy']) statuses.push((await h.request({ method: 'GET', url })).statusCode);
    expect(statuses).toEqual([200, 200, 429, 200]);
  });

  it('lets one address open the page many times in a window', async () => {
    const h = await harness(db);
    for (let view = 0; view < 5; view += 1) {
      for (const url of paths) expect((await h.request({ method: 'GET', url })).statusCode).toBe(200);
    }
  });
});

describe('the page is whole', () => {
  it('every file it names is there', () => {
    const named = [
      ...matches(page, /(?:href|src)="((?:css|js|img|fonts)\/[^"]+|site\.webmanifest)"/g).map((name) => `/${name}`),
      ...matches(page, new RegExp(`content="${ORIGIN}(/[^"]+\\.png)"`, 'g')),
      ...files
        .filter((file) => file.path.endsWith('.css'))
        .flatMap((file) => matches(file.body.toString('utf8'), /url\(([^)]+)\)/g).map((name) => posix.join(dirname(file.path), name))),
      ...files
        .filter((file) => file.path.endsWith('.js'))
        .flatMap((file) => matches(file.body.toString('utf8'), /from '([^']+)'/g).map((name) => posix.join(dirname(file.path), name))),
      ...matches(textOf('/site.webmanifest'), /"src":\s*"([^"]+)"/g).map((name) => posix.join('/', name)),
    ];
    expect(named.length).toBeGreaterThan(25);
    expect(named.filter((name) => !paths.includes(name))).toEqual([]);
  });

  it('every link goes somewhere: a part of the page, a page of this server, or an https address', () => {
    const ids = matches(page, /\sid="([^"]+)"/g);
    expect(new Set(ids).size).toBe(ids.length);
    for (const href of matches(page, /<a [^>]*?href="([^"]*)"/g)) {
      if (href.startsWith('#')) expect(ids).toContain(href.slice(1));
      else if (href.startsWith('/')) expect(Object.values(LEGAL_PATHS)).toContain(href);
      else expect(href).toMatch(/^https:\/\//);
    }
  });

  it('has no inline script or style, which its policy would refuse, and asks for nothing from elsewhere', () => {
    expect(page).not.toMatch(/<style|\sstyle=|\son[a-z]+=|javascript:/);
    for (const tag of matches(page, /(<script\b[^>]*>[^<]*)/g)) expect(tag).toMatch(/ src="js\/[a-z-]+\.js">$/);
    for (const file of files.filter(({ path }) => /\.(css|js)$/.test(path))) {
      const text = file.body.toString('utf8');
      expect(text).not.toMatch(/\bfetch\(|XMLHttpRequest|sendBeacon|WebSocket|document\.cookie/);
      expect(text).not.toMatch(/(?:url\(|from |import\()['"]?https?:/);
      expect(text).not.toMatch(/\sstyle="/);
    }
  });

  it('says what the family and the law ask: the alcohol line, 18 and over, Powered by Automatos AI', () => {
    expect(page).toContain('stopping suddenly can be dangerous');
    expect(page).toContain('18 and over');
    expect(page).toMatch(/Powered by <b>Automatos AI<\/b>/);
    expect(page).toContain('<span aria-current="page">Fourteen</span>');
    for (const path of Object.values(LEGAL_PATHS)) expect(page).toContain(`href="${path}"`);
  });

  it('keeps the licence of each font it serves beside it', () => {
    expect(readFileSync(`${SITE_DIR}css/base.css`, 'utf8').match(/@font-face/g)).toHaveLength(4);
    expect(paths.filter((path) => /^\/fonts\/.*\.txt$/.test(path))).toHaveLength(3);
  });
});
