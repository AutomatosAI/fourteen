// The check-in by hand (C-13; US-107): 20 to 600 minutes, a start no earlier than today (or
// yesterday while it is open), and never a session that ends after now, so the server's 409
// session_not_finished is never invited. What is sent, and whether the server kept it.

import { describe, expect, it } from 'vitest';

import * as model from '../check-in';

const MINUTE = 60_000;
/** Sunday 17 January 2027, 07:30 on the phone's clock. */
const NOW = new Date(2027, 0, 17, 7, 30).getTime();
const at = (hours: number, minutes: number) => new Date(2027, 0, 17, hours, minutes).getTime();

describe('the first draft', () => {
  it('is 45 minutes of Gym ending at or before now', () => {
    const bounds = model.boundsOf(NOW, false);
    const draft = model.firstDraft(bounds);
    expect(draft).toEqual({ type: 'strength', minutes: 45, startMs: at(6, 45) });
    expect(model.finished(draft, bounds)).toBe(true);
  });

  it('is shorter early in the day, and not offered before 20 minutes have passed', () => {
    const half = model.boundsOf(at(0, 30), false);
    expect(model.firstDraft(half)).toMatchObject({ minutes: 30, startMs: at(0, 0) });
    const early = model.boundsOf(at(0, 10), false);
    const draft = model.firstDraft(early);
    expect(draft.minutes).toBe(20);
    expect(model.finished(draft, early)).toBe(false);
  });

  it('reaches back into yesterday only while yesterday is open', () => {
    expect(model.boundsOf(at(0, 10), true).earliestMs).toBe(new Date(2027, 0, 16).getTime());
    expect(model.boundsOf(at(0, 10), false).earliestMs).toBe(new Date(2027, 0, 17).getTime());
    expect(model.firstDraft(model.boundsOf(at(0, 10), true)).startMs).toBe(at(0, 10) - 45 * MINUTE);
  });
});

describe('the steppers never offer a session that has not finished', () => {
  const bounds = model.boundsOf(NOW, false);
  const first = model.firstDraft(bounds);

  it('longer moves the start earlier once the end reaches now', () => {
    const longer = model.longer(first, bounds);
    expect(longer).toMatchObject({ minutes: 50, startMs: at(6, 40) });
    expect(model.finished(longer, bounds)).toBe(true);
  });

  it('later stops where the end would pass now', () => {
    expect(model.canLater(first, bounds)).toBe(false);
    expect(model.later(first, bounds)).toBe(first);
    const earlier = model.earlier(first, bounds);
    expect(earlier.startMs).toBe(at(6, 30));
    expect(model.canLater(earlier, bounds)).toBe(true);
    expect(model.later(earlier, bounds)).toEqual(first);
  });

  it('every step from the first draft stays finished', () => {
    const steps = [
      (d: model.Draft) => model.longer(d, bounds),
      (d: model.Draft) => model.shorter(d),
      (d: model.Draft) => model.earlier(d, bounds),
      (d: model.Draft) => model.later(d, bounds),
    ];
    let draft = first;
    for (let round = 0; round < 40; round += 1) {
      draft = steps[round % steps.length]?.(draft) ?? draft;
      expect(model.finished(draft, bounds)).toBe(true);
    }
  });

  it('holds 20 to 600 minutes and the start of the day', () => {
    const shortest = { ...first, minutes: 20 };
    expect(model.canShorter(shortest)).toBe(false);
    expect(model.shorter(shortest)).toBe(shortest);
    const late = model.boundsOf(at(23, 59), true);
    const longest = { type: 'run' as const, minutes: 600, startMs: at(12, 0) };
    expect(model.canLonger(longest, late)).toBe(false);
    expect(model.longer(longest, late)).toBe(longest);
    const atStart = { ...first, startMs: at(0, 0), minutes: 20 };
    expect(model.canEarlier(atStart, bounds)).toBe(false);
    expect(model.earlier(atStart, bounds)).toBe(atStart);
    const full = { ...first, startMs: at(0, 0), minutes: 450 };
    expect(model.canLonger(full, bounds)).toBe(false);
  });
});

describe('what is sent, and what came back', () => {
  const bounds = model.boundsOf(NOW, false);
  const draft = model.withType(model.firstDraft(bounds), 'run');

  it('sends the start as an ISO time, the minutes and the type: no day, no place', () => {
    const session = model.sessionOf(draft);
    expect(session).toEqual({
      startedAt: new Date(at(6, 45)).toISOString(),
      minutes: 45,
      type: 'run',
    });
    expect(Object.keys(session).sort()).toEqual(['minutes', 'startedAt', 'type']);
  });

  it('knows whether the server kept this one or one already there', () => {
    const session = model.sessionOf(draft);
    const kept = { date: '2027-01-17', ...session, source: 'manual' as const };
    expect(model.wasAdded(session, kept)).toBe(true);
    expect(model.wasAdded(session, { ...kept, source: 'health' })).toBe(false);
    expect(model.wasAdded(session, { ...kept, minutes: 30 })).toBe(false);
    expect(model.wasAdded(session, { ...kept, type: 'walk' })).toBe(false);
    expect(model.wasAdded(session, { ...kept, startedAt: '2027-01-17T05:00:00Z' })).toBe(false);
  });

  it('words the start on the phone’s clock', () => {
    expect(model.startWords(at(7, 30), NOW)).toBe('Today, 07:30');
    expect(model.startWords(new Date(2027, 0, 16, 21, 0).getTime(), NOW)).toBe('Yesterday, 21:00');
  });
});
