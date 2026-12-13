// GET /j/{code}: the page an invite link opens in a browser, for a phone where the link did not open
// the app. No sign-in. It shows the code and one link that opens the app (fourteen://join/{code}),
// and it never asks the database: a good code, a dead one and one that never existed get the same
// page, so it says nothing about whether the code works. A path that does not have a code's shape
// gets the page without a code or a link.
//
// No script, no cookie, nothing loaded from anywhere else: the one inline style is allowed by its
// hash in a Content-Security-Policy that allows nothing else, and the page is never framed, cached
// or sent with a referrer. The code is shown upper-cased, only when it has a code's shape, and
// HTML-escaped all the same.

import { createHash } from 'node:crypto';

import type { Request, Response } from 'express';

import { inviteCodeOf, type InviteCode } from '../invites/codes.js';
import { INVITE_PAGE } from '../strings.js';

/** The app's own link scheme (app.json `scheme`). */
export const APP_JOIN_LINK_PREFIX = 'fourteen://join/';

const STYLE = [
  'body{font-family:system-ui,sans-serif;margin:0;padding:2rem 1.5rem;background:#101010;color:#f4f4f4;line-height:1.5}',
  'main{max-width:28rem;margin:0 auto}',
  'p.code{font-size:2.5rem;letter-spacing:.3em;font-weight:700;margin:.25rem 0 1.5rem}',
  'a{display:inline-block;padding:.75rem 1.25rem;border-radius:.5rem;background:#f4f4f4;color:#101010;text-decoration:none;font-weight:600}',
].join('');

const STYLE_HASH = createHash('sha256').update(STYLE).digest('base64');

export const INVITE_PAGE_CSP = [
  "default-src 'none'",
  `style-src 'sha256-${STYLE_HASH}'`,
  "base-uri 'none'",
  "form-action 'none'",
  "frame-ancestors 'none'",
].join('; ');

const HEADERS: Readonly<Record<string, string>> = {
  'Content-Type': 'text/html; charset=utf-8',
  'Content-Security-Policy': INVITE_PAGE_CSP,
  'Cache-Control': 'no-store',
  'Referrer-Policy': 'no-referrer',
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
};

const ESCAPES: Readonly<Record<string, string>> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };

export function escapeHtml(text: string): string {
  return text.replace(/[&<>"']/g, (char) => ESCAPES[char] ?? char);
}

function bodyFor(code: InviteCode | null): string {
  if (code === null) return `<p>${escapeHtml(INVITE_PAGE.noCode)}</p>`;
  const safe = escapeHtml(code);
  return [
    `<p>${escapeHtml(INVITE_PAGE.codeLabel)}</p>`,
    `<p class="code">${safe}</p>`,
    `<p><a href="${APP_JOIN_LINK_PREFIX}${safe}">${escapeHtml(INVITE_PAGE.open)}</a></p>`,
    `<p>${escapeHtml(INVITE_PAGE.noApp)}</p>`,
  ].join('');
}

/** The page's HTML for a code (null: none, or not a code's shape). */
export function invitePageOf(code: InviteCode | null): string {
  return [
    '<!doctype html><html lang="en"><head><meta charset="utf-8">',
    '<meta name="viewport" content="width=device-width, initial-scale=1">',
    '<meta name="referrer" content="no-referrer">',
    `<title>${escapeHtml(INVITE_PAGE.title)}</title><style>${STYLE}</style></head>`,
    `<body><main><h1>${escapeHtml(INVITE_PAGE.heading)}</h1>${bodyFor(code)}</main></body></html>`,
  ].join('');
}

export function invitePage(req: Request, res: Response): void {
  res.status(200).set(HEADERS).send(invitePageOf(inviteCodeOf(req.params.code)));
}
