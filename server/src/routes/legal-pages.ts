// GET /privacy and GET /terms: the two pages the app links to from Welcome, the consent step and
// Settings (the build's EXPO_PUBLIC_PRIVACY_URL and EXPO_PUBLIC_TERMS_URL). No sign-in: a person
// reads them before they have an account. The words are legal/words.ts's; the page is page.ts's.
// GET /delete-account is drawn the same way, with legal/delete-account.ts's words: the page the
// store listing links to for deleting an account, in the app or without it. A page's links go to
// the server's other pages by path only.

import type { Request, Response } from 'express';

import { DELETE_ACCOUNT } from '../legal/delete-account.js';
import { LEGAL_PAGE_WORDS, PRIVACY, TERMS, type LegalPage, type LegalSection, type PageLink } from '../legal/words.js';

import { escapeHtml, pageHtml, pagePolicyOf, sendPage, type Page } from './page.js';

const STYLE = [
  'body{font-family:system-ui,sans-serif;margin:0;padding:2rem 1.5rem;background:#101010;color:#f4f4f4;line-height:1.6}',
  'main{max-width:40rem;margin:0 auto}',
  'h2{font-size:1.15rem;margin:2rem 0 .5rem}',
  'li{margin:.4rem 0}',
  'a{color:#f4f4f4}',
].join('');

export const LEGAL_PAGE_CSP = pagePolicyOf(STYLE);

function sectionHtml({ heading, lines, ordered }: LegalSection): string {
  const items = lines.map((line) => `<li>${escapeHtml(line)}</li>`).join('');
  const list = ordered === true ? 'ol' : 'ul';
  return `<h2>${escapeHtml(heading)}</h2><${list}>${items}</${list}>`;
}

function linkHtml({ label, path }: PageLink): string {
  return `<p><a href="${escapeHtml(path)}">${escapeHtml(label)}</a></p>`;
}

function pageFor(page: LegalPage): Page {
  const contact = escapeHtml(page.contact);
  const body = [
    `<p>${escapeHtml(page.updated)}</p>`,
    ...page.sections.map(sectionHtml),
    `<p>${escapeHtml(LEGAL_PAGE_WORDS.questions)} <a href="mailto:${contact}">${contact}</a></p>`,
    ...(page.links ?? []).map(linkHtml),
  ].join('');
  return { title: page.title, heading: page.title, style: STYLE, body };
}

export function legalPageOf(page: LegalPage): string {
  return pageHtml(pageFor(page));
}

export function privacyPage(_req: Request, res: Response): void {
  sendPage(res, pageFor(PRIVACY));
}

export function termsPage(_req: Request, res: Response): void {
  sendPage(res, pageFor(TERMS));
}

export function deleteAccountPage(_req: Request, res: Response): void {
  sendPage(res, pageFor(DELETE_ACCOUNT));
}
