// The safety gate (US-121; src/safety): what a person writes is screened before it is sent
// (checkBeforeSend), and what a coach writes before it is shown (checkBeforeShow, through
// screenReply). Read from the whole product tree, comments removed: every call that sends a
// person's words is made by one known file, through the screen, and the screen runs the check;
// every coach reply is screened where it arrives; only the reducer reads a reply's words as they
// came; and the screen is the gate's. The alcohol line the safety card shows is the first run's.

import { describe, expect, it } from 'vitest';

import { SAFETY_COPY } from '../../safety/strings';
import { ALCOHOL_LINE } from '../../welcome/strings';
import {
  COACH_TEXT_DRAWERS,
  REPLY_SCREENS,
  SENDERS,
  UNSCREENED_READER,
} from './settings/safety-gate';
import { codeOf } from './support/code';
import { productFiles } from './support/tree';

const files = productFiles().map((file) => ({ file, code: codeOf(file) }));
const callers = (call: string) =>
  files
    .filter(({ code }) => code.includes(call) && !code.includes(`function ${call}`))
    .map(({ file }) => file);

describe('what a person writes is screened before it is sent', () => {
  it.each(SENDERS.map((sender) => [sender.call, sender] as const))(
    '%s is made by one known file, through the screen',
    (_call, sender) => {
      const defined = files.filter(({ code }) => code.includes(`function ${sender.call}`));
      expect(defined).toHaveLength(1);
      expect(callers(sender.call)).toEqual([sender.file]);
      expect(codeOf(sender.file)).toContain(sender.through);
      expect(codeOf(sender.screen)).toContain('checkBeforeSend(');
    },
  );

  it('the screen checks every list (the gate’s own function)', () => {
    expect(codeOf('src/safety/gate.ts')).toMatch(/export function checkBeforeSend\(/);
  });
});

describe('what a coach writes is screened before it is shown', () => {
  it.each(REPLY_SCREENS)('%s screens a reply where it arrives', (file) => {
    expect(codeOf(file)).toContain('screenReply(');
  });

  it('the screen runs the gate’s check', () => {
    expect(codeOf('src/safety/screen.ts')).toContain('checkBeforeShow(');
  });

  it('draws a coach’s words only where the rows carry screened words', () => {
    const drawers = files
      .filter(({ code }) => code.includes('<CoachBubble'))
      .map(({ file }) => file);
    expect(drawers).toEqual([...COACH_TEXT_DRAWERS].sort());
    expect(codeOf('src/coaches/thread-view.ts')).toContain('screened.shown');
    expect(codeOf('src/chat/view.ts')).toContain('screened.shown');
  });

  it('only the reducer reads a reply’s words as they came', () => {
    const readers = files.filter(({ code }) => /\bunscreened\b/.test(code)).map(({ file }) => file);
    expect(readers).toEqual([UNSCREENED_READER]);
  });
});

describe('the safety card’s words', () => {
  it('uses the first run’s alcohol line, word for word', () => {
    expect(SAFETY_COPY.alcohol).toBe(ALCOHOL_LINE);
  });
});
