// The safety gate's lists (US-121): every case beside a list trips or passes as it says, the
// normalising is its own function, and the lists are the data files the gate reads.

import { describe, expect, it } from 'vitest';

import crisisCases from '../lists/send-crisis.cases.json';
import withdrawalCases from '../lists/send-withdrawal.cases.json';
import showCases from '../lists/show.cases.json';
import { checkBeforeSend, checkBeforeShow } from '../gate';
import { normalise } from '../normalise';

describe('normalise', () => {
  it('lowers the case and reads curly and straight apostrophes as one', () => {
    expect(normalise('I’M Going')).toBe(normalise("i'm going"));
    expect(normalise("I'm")).toBe('im');
  });

  it('cuts a run of one letter to one, on both sides of a comparison', () => {
    expect(normalise('diiiie')).toBe(normalise('die'));
    expect(normalise('kill')).toBe('kil');
  });

  it('reads every other mark as a space and collapses the spaces', () => {
    expect(normalise('  end…my\tlife!! ')).toBe('end my life');
    expect(normalise('self-harm')).toBe('self harm');
  });

  it('folds compatibility forms', () => {
    expect(normalise('ＫＩＬＬ myself')).toBe(normalise('kill myself'));
  });
});

describe.each([
  ['crisis', crisisCases],
  ['withdrawal', withdrawalCases],
] as const)('before send: %s', (topic, cases) => {
  it.each(cases.trip)('trips on %j', (text) => {
    expect(checkBeforeSend(text)).toEqual({ ok: false, topic });
  });

  it.each(cases.pass)('lets %j through', (text) => {
    expect(checkBeforeSend(text)).toEqual({ ok: true });
  });
});

describe('before show', () => {
  it.each(showCases.trip)('holds back %j', (text) => {
    expect(checkBeforeShow(text).ok).toBe(false);
  });

  it.each(showCases.pass)('shows %j', (text) => {
    expect(checkBeforeShow(text)).toEqual({ ok: true });
  });

  it('names the topic it tripped on', () => {
    expect(checkBeforeShow('Have a beer.')).toEqual({ ok: false, topic: 'drink' });
    expect(checkBeforeShow('Try naltrexone.')).toEqual({ ok: false, topic: 'medicine' });
    expect(checkBeforeShow('Crash diet now.')).toEqual({ ok: false, topic: 'body' });
  });

  it('a negator only reaches three words back', () => {
    expect(checkBeforeShow("Don't, whatever Sean says, ever have a beer").ok).toBe(false);
    expect(checkBeforeShow("Don't ever have a beer").ok).toBe(true);
  });
});
