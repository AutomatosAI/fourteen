// GET / and the files it loads: Fourteen's public website, the files in server/site/ as they are
// written there (no build step). Everything in that folder is public and is served, each under its
// own path: they are read once, so no request ever names a file on the disk.
//
// The page runs its own script and loads nothing from anywhere else, and its policy says so. Two
// words in index.html are filled in here: the address the page is on, and where Join goes.

import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { basename, extname, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { brotliCompressSync, constants } from 'node:zlib';

import type { Request, RequestHandler, Response } from 'express';

/** Beside src/ and beside dist/: the same two steps up from both. */
export const SITE_DIR = fileURLToPath(new URL('../../site/', import.meta.url));

/** Where the page's Join buttons go. There is no public test link yet, so a person asks to join:
 * put the TestFlight public link here when there is one. */
export const JOIN_URL = 'https://automatos.app/contact';

export const SITE_CSP = [
  "default-src 'none'",
  "script-src 'self'",
  "style-src 'self'",
  "img-src 'self'",
  "font-src 'self'",
  "manifest-src 'self'",
  "base-uri 'none'",
  "form-action 'none'",
  "frame-ancestors 'none'",
].join('; ');

const PAGE = 'index.html';
// The page, its styles and its scripts are asked about again each time, so a deploy is never half seen.
const ASK_AGAIN = 'no-cache';
const A_DAY = 'public, max-age=86400';
const A_MONTH = 'public, max-age=2592000';

type Kind = Readonly<{ type: string; cache: string; text: boolean }>;

const KINDS: Readonly<Record<string, Kind>> = {
  '.html': { type: 'text/html; charset=utf-8', cache: ASK_AGAIN, text: true },
  '.css': { type: 'text/css; charset=utf-8', cache: ASK_AGAIN, text: true },
  '.js': { type: 'text/javascript; charset=utf-8', cache: ASK_AGAIN, text: true },
  '.webmanifest': { type: 'application/manifest+json; charset=utf-8', cache: A_DAY, text: true },
  '.txt': { type: 'text/plain; charset=utf-8', cache: A_DAY, text: true },
  '.svg': { type: 'image/svg+xml', cache: A_DAY, text: true },
  '.png': { type: 'image/png', cache: A_DAY, text: false },
  '.webp': { type: 'image/webp', cache: A_DAY, text: false },
  '.woff2': { type: 'font/woff2', cache: A_MONTH, text: false },
};

export type SiteFile = Readonly<{ path: string; kind: Kind; body: Buffer; small: Buffer | null; etag: string }>;

function fileOf(name: string, body: Buffer): SiteFile {
  const kind = KINDS[extname(name)];
  if (kind === undefined) throw new Error(`site/${name}: no content type for this kind of file (src/routes/site.ts)`);
  return {
    path: name === PAGE ? '/' : `/${name}`,
    kind,
    body,
    small: kind.text ? brotliCompressSync(body, { params: { [constants.BROTLI_PARAM_QUALITY]: 9 } }) : null,
    etag: `"${createHash('sha256').update(body).digest('base64url').slice(0, 27)}"`,
  };
}

let kept: readonly SiteFile[] | null = null;

/** Every file but the page, read the first time an app is built and kept. */
function assets(): readonly SiteFile[] {
  kept ??= readdirSync(SITE_DIR, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => relative(SITE_DIR, `${entry.parentPath}${sep}${entry.name}`).split(sep).join('/'))
    .filter((name) => name !== PAGE && !basename(name).startsWith('.')) // a .DS_Store is nobody's page
    .map((name) => fileOf(name, readFileSync(`${SITE_DIR}${name}`)));
  return kept;
}

const inAttribute = (text: string): string => text.replaceAll('&', '&amp;').replaceAll('"', '&quot;').replaceAll('<', '&lt;');

/** The page and its files, for the address the site is on. */
export function siteFiles(origin: string): readonly SiteFile[] {
  const page = readFileSync(`${SITE_DIR}${PAGE}`, 'utf8').replaceAll('__ORIGIN__', inAttribute(origin)).replaceAll('__JOIN__', inAttribute(JOIN_URL));
  return [fileOf(PAGE, Buffer.from(page)), ...assets()];
}

export function sendSiteFile(file: SiteFile): RequestHandler {
  return (req: Request, res: Response): void => {
    const small = file.small !== null && req.acceptsEncodings('br') === 'br' ? file.small : null;
    res.set({
      'Content-Type': file.kind.type,
      'Content-Security-Policy': SITE_CSP,
      'Cache-Control': file.kind.cache,
      ETag: small === null ? file.etag : file.etag.replace(/"$/, '-br"'),
      'Referrer-Policy': 'no-referrer',
      'X-Content-Type-Options': 'nosniff',
      'X-Frame-Options': 'DENY',
      ...(file.small === null ? {} : { Vary: 'Accept-Encoding' }),
    });
    if (req.fresh) {
      res.status(304).end();
      return;
    }
    if (small !== null) res.set('Content-Encoding', 'br');
    res.status(200).send(small ?? file.body);
  };
}
