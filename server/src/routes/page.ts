// What the server's few web pages share (the invite page, the privacy policy, the terms): one
// static page with no script, no cookie and nothing loaded from anywhere else. A page's one inline
// style is allowed by its hash in a Content-Security-Policy that allows nothing else, and a page is
// never framed, cached or sent with a referrer. Text put in a page goes through escapeHtml.

import { createHash } from 'node:crypto';

import type { Response } from 'express';

export interface Page {
  title: string;
  heading: string;
  /** The page's whole inline style. */
  style: string;
  /** HTML, already escaped. */
  body: string;
}

const ESCAPES: Readonly<Record<string, string>> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };

export function escapeHtml(text: string): string {
  return text.replace(/[&<>"']/g, (char) => ESCAPES[char] ?? char);
}

/** The policy that allows this style and nothing else. */
export function pagePolicyOf(style: string): string {
  const hash = createHash('sha256').update(style).digest('base64');
  return [
    "default-src 'none'",
    `style-src 'sha256-${hash}'`,
    "base-uri 'none'",
    "form-action 'none'",
    "frame-ancestors 'none'",
  ].join('; ');
}

export function pageHtml({ title, heading, style, body }: Page): string {
  return [
    '<!doctype html><html lang="en"><head><meta charset="utf-8">',
    '<meta name="viewport" content="width=device-width, initial-scale=1">',
    '<meta name="referrer" content="no-referrer">',
    `<title>${escapeHtml(title)}</title><style>${style}</style></head>`,
    `<body><main><h1>${escapeHtml(heading)}</h1>${body}</main></body></html>`,
  ].join('');
}

export function sendPage(res: Response, page: Page): void {
  res
    .status(200)
    .set({
      'Content-Type': 'text/html; charset=utf-8',
      'Content-Security-Policy': pagePolicyOf(page.style),
      'Cache-Control': 'no-store',
      'Referrer-Policy': 'no-referrer',
      'X-Content-Type-Options': 'nosniff',
      'X-Frame-Options': 'DENY',
    })
    .send(pageHtml(page));
}
