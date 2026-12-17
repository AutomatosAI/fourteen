// How the big night's cards and sheet are put together (PRD-004 US-403), read from their source: the
// pint button first on the day, then the words, then Chef's thread; one question the morning after;
// the wording asked for before telling and never for "Just me"; and the pint's sheet as a way in.

import { readFileSync } from 'node:fs';
import path from 'node:path';

import { describe, expect, it } from 'vitest';

const SRC = path.resolve(__dirname, '../..');
const read = (file: string) => readFileSync(path.join(SRC, file), 'utf8');

describe('Today on a big night', () => {
  const cards = read('big-nights/BigNightCards.tsx');

  it('puts the pint button first, then the fixed words, then Chef’s own thread', () => {
    const order = ['PINT_COPY.button', 'tonightTitle', 'tonightBody', "threadPath('chef')"];
    const places = order.map((each) => cards.indexOf(each, cards.indexOf('function Tonight')));
    expect(places.every((place) => place > 0)).toBe(true);
    expect([...places].sort((one, other) => one - other)).toEqual(places);
  });

  it('asks one question in the morning: the night’s in place of the pint’s, and deals with both', () => {
    expect(cards).toMatch(/asking === null \? \(\s*<FollowUpCard/);
    expect(cards).toContain('if (pintWaits) acknowledge.mutate()');
    expect(read('today/TodayScreen.tsx')).not.toContain('<FollowUpCard');
  });

  it('says only the person sees the question', () => {
    expect(cards).toContain('<WhoSees seen="you" />');
  });
});

describe('marking one', () => {
  const form = read('big-nights/BigNightForm.tsx');

  it('asks for the wording before a group is told, and never for “Just me”', () => {
    expect(form).toContain('more.first(() => run(() => changes.tell(');
    const justMe = form.slice(form.indexOf('    justMe: ('), form.indexOf('    tell: ('));
    expect(justMe).toMatch(/run\(\s*\(\) => changes\.justMe\(/);
    expect(justMe).not.toContain('more.');
  });

  it('puts Just me first, and names the group it tells', () => {
    expect(form.indexOf('BIG_NIGHT_COPY.justMe}')).toBeLessThan(
      form.indexOf('BIG_NIGHT_COPY.tellNamed'),
    );
    expect(form).toContain('<GroupChoice');
  });

  it('is open from the week screen and from the pint sheet, where the server has it', () => {
    expect(read('week-plan/WeekScreen.tsx')).toContain('<WeekNights');
    expect(read('pint/PintSheet.tsx')).toContain('{offered ? (');
    expect(read('pint/PintSheet.tsx')).toContain('<BigNightForm');
  });
});
