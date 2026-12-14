// "Powered by Automatos AI" (product rule 10): one constant, beside the app's name, drawn by one
// caption, and that caption rendered on the first screen a signed-out person sees (the first-run
// screen, C-01, or in a build with no Clerk key or server address the not-configured screen in its place)
// and in Settings → About, under the version. The tests read the files' syntax trees, as the
// release audits do: vitest runs in node, with no React Native renderer.

import { describe, expect, it } from 'vitest';

import appJson from '../../../app.json';
import { codeOf } from '../../release/__tests__/support/code';
import { rendersFrom } from '../../release/__tests__/support/jsx';
import { APP_NAME, POWERED_BY } from '../strings';

const CAPTION = 'src/brand/PoweredBy.tsx';
const WELCOME = 'src/welcome/WelcomeScreen.tsx';
const ABOUT = 'src/about/AboutSection.tsx';
const AUTH_ROOT = 'src/auth/AuthRoot.tsx';

/** The body of one function of a file's code, from its declaration to the next one. */
function functionBody(code: string, name: string): string {
  const start = code.indexOf(`function ${name}(`);
  if (start === -1) return '';
  const next = code.indexOf('\nfunction ', start + 1);
  return code.slice(start, next === -1 ? undefined : next);
}

describe('the Powered by line', () => {
  it('says exactly "Powered by Automatos AI", beside the name app.json carries', () => {
    expect(POWERED_BY).toBe('Powered by Automatos AI');
    expect(APP_NAME).toBe(appJson.expo.name);
  });

  it('is drawn by the one caption, from the constant, in the muted tone (tokens only)', () => {
    const code = codeOf(CAPTION);
    expect(code).toContain('{POWERED_BY}');
    expect(code).toContain('tone="muted"');
    expect(code).not.toMatch(/Powered by/);
  });

  it.each([WELCOME, ABOUT, AUTH_ROOT])('%s renders the caption', (file) => {
    expect(rendersFrom(file, CAPTION)).toBe(true);
  });

  it('sits at the foot of the first-run screen, after Get started and the legal line', () => {
    const code = codeOf(WELCOME);
    const start = code.indexOf('WELCOME_COPY.getStarted');
    expect(start).toBeGreaterThan(-1);
    expect(code.indexOf('<LegalLine')).toBeGreaterThan(start);
    expect(code.lastIndexOf('<PoweredBy')).toBeGreaterThan(code.indexOf('<LegalLine'));
  });

  it('sits on the not-configured screen, under its message', () => {
    const screen = functionBody(codeOf(AUTH_ROOT), 'SignInNotConfigured');
    const message = screen.indexOf('AUTH_COPY.notConfiguredMessage');
    expect(message).toBeGreaterThan(-1);
    expect(screen.indexOf('<PoweredBy')).toBeGreaterThan(message);
  });

  it('sits under the version in About', () => {
    const code = codeOf(ABOUT);
    const version = code.indexOf('{VERSION}');
    expect(version).toBeGreaterThan(-1);
    expect(code.indexOf('<PoweredBy')).toBeGreaterThan(version);
  });

  it('is written nowhere else: no other product file spells the words', () => {
    expect(codeOf(WELCOME)).not.toContain(POWERED_BY);
    expect(codeOf(ABOUT)).not.toContain(POWERED_BY);
    expect(codeOf(AUTH_ROOT)).not.toContain(POWERED_BY);
  });
});
