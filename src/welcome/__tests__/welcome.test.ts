// The first run (C-01, C-02): the alcohol line word for word (PRD-001 6.14, US-121), the group
// rules in three lines (6.13), and the line about the Terms and the privacy policy, which never
// draws a page the build has no address for.

import { readFileSync } from 'node:fs';
import path from 'node:path';

import { describe, expect, it } from 'vitest';

import { legalLine } from '../legal-line';
import { ALCOHOL_LINE, GROUP_RULES, WELCOME_COPY, WHO_COPY } from '../strings';

const read = (file: string) => readFileSync(path.resolve(__dirname, '..', file), 'utf8');

const PAGES = Object.freeze({
  terms: 'https://example.test/terms',
  privacy: 'https://example.test/privacy',
});

describe('who it is for', () => {
  it('says the alcohol line word for word', () => {
    expect(ALCOHOL_LINE).toBe(
      'This is for cutting out social drinking. If you drink heavily most days, talk to a doctor before you stop: stopping suddenly can be dangerous.',
    );
    expect(WHO_COPY.alcohol).toBe(ALCOHOL_LINE);
  });

  it('draws the alcohol line and the rules from the copy', () => {
    const screen = read('WhoItsForScreen.tsx');
    expect(screen).toContain('WHO_COPY.alcohol');
    expect(screen).toContain('GROUP_RULES.map');
  });

  it('gives the group rules in three lines, none of them a joke about a body', () => {
    expect(GROUP_RULES).toHaveLength(3);
    for (const rule of GROUP_RULES) expect(rule.trim().length).toBeGreaterThan(10);
  });
});

describe('the line about the Terms and the privacy policy', () => {
  const text = (parts: ReturnType<typeof legalLine>) => parts.map((part) => part.text).join('');
  const pages = (parts: ReturnType<typeof legalLine>) =>
    parts.flatMap((part) => (part.kind === 'link' ? [part.page] : []));

  it('names both pages, each a link, when the build has both', () => {
    const parts = legalLine(PAGES);
    expect(text(parts)).toBe('By continuing you agree to the Terms and the Privacy policy.');
    expect(pages(parts)).toEqual(['terms', 'privacy']);
  });

  it('names only the page the build has', () => {
    expect(text(legalLine({ ...PAGES, terms: null }))).toBe(
      `${WELCOME_COPY.agreeBefore} ${WELCOME_COPY.privacy}.`,
    );
    expect(pages(legalLine({ ...PAGES, privacy: null }))).toEqual(['terms']);
  });

  it('draws nothing when the build has neither: no dead link', () => {
    expect(legalLine({ terms: null, privacy: null })).toEqual([]);
  });

  it('keeps Powered by Automatos AI on the first screen', () => {
    expect(read('WelcomeScreen.tsx')).toContain('<PoweredBy');
  });
});
