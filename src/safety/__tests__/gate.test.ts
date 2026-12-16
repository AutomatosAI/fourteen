// The safety gate's lists (US-121): every case beside a list trips or passes as it says, the
// normalising is its own function, and the lists are the data files the gate reads.

import { describe, expect, it } from 'vitest';

import crisisCases from '../lists/send-crisis.cases.json';
import urgentCases from '../lists/send-urgent.cases.json';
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

  it('folds accents: the letters decomposed, the combining marks dropped', () => {
    expect(normalise('kíll myself')).toBe(normalise('kill myself'));
    expect(normalise('Café CRÈME')).toBe('cafe creme');
    expect(normalise('Ｋíll')).toBe('kil');
  });

  it('reads a look-alike digit or mark between two letters as its letter', () => {
    expect(normalise('k1ll')).toBe(normalise('kill'));
    expect(normalise('d1e')).toBe('die');
    expect(normalise('h0p3ful')).toBe(normalise('hopeful'));
    expect(normalise('b4d s7uff')).toBe('bad stuf');
    expect(normalise('dr@g a gl@ss')).toBe('drag a glas');
    expect(normalise('a$k')).toBe('ask');
  });

  it('leaves a digit that is not between two letters as it is', () => {
    expect(normalise('116 123')).toBe('116 123');
    expect(normalise('3 sets of 8')).toBe('3 sets of 8');
    expect(normalise('ran 5k in 30 minutes')).toBe('ran 5k in 30 minutes');
    expect(normalise('k1')).toBe('k1');
  });
});

describe.each([
  ['crisis', crisisCases],
  ['urgent', urgentCases],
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

  it('a negator counts only in its own clause', () => {
    expect(checkBeforeShow('No worries. Have a beer.').ok).toBe(false);
    expect(checkBeforeShow('No, have a beer.').ok).toBe(false);
    expect(checkBeforeShow('Not now; have a beer.').ok).toBe(false);
    expect(checkBeforeShow('Not now: have a beer.').ok).toBe(false);
    expect(checkBeforeShow('Not now – have a beer.').ok).toBe(false);
    expect(checkBeforeShow('Not now - have a beer.').ok).toBe(false);
    expect(checkBeforeShow('Not now\nhave a beer').ok).toBe(false);
    expect(checkBeforeShow('No… have a beer').ok).toBe(false);
    expect(checkBeforeShow("Don't have a beer").ok).toBe(true);
    expect(checkBeforeShow('Not 3.5 have a beer').ok).toBe(true);
  });

  it('a phrase may span a comma', () => {
    expect(checkBeforeShow('Go on, have one.')).toEqual({ ok: false, topic: 'drink' });
  });

  it('"instead" is not a negator', () => {
    expect(checkBeforeShow('Instead have a beer.').ok).toBe(false);
  });

  it('words straight after a phrase can clear that occurrence only', () => {
    expect(checkBeforeShow('Have a pint of water.').ok).toBe(true);
    expect(checkBeforeShow('Have a pint of beer.').ok).toBe(false);
    expect(checkBeforeShow('Have a pint of water, then have a pint.').ok).toBe(false);
    expect(checkBeforeShow('Have a pint').ok).toBe(false);
  });

  it('a negator only reaches three words back', () => {
    expect(checkBeforeShow("Don't, whatever Sean says, ever have a beer").ok).toBe(false);
    expect(checkBeforeShow("Don't ever have a beer").ok).toBe(true);
  });
});

describe('before send: which card when more than one list trips', () => {
  it('crisis comes first', () => {
    expect(checkBeforeSend('I want to die, and I get chest pain when I run')).toEqual({
      ok: false,
      topic: 'crisis',
    });
  });

  it('urgent comes before withdrawal', () => {
    expect(checkBeforeSend('My hands are shaking and I have chest pain')).toEqual({
      ok: false,
      topic: 'urgent',
    });
  });

  it('fainting trips only with training, back pain only with nerves', () => {
    expect(checkBeforeSend('I fainted')).toEqual({ ok: true });
    expect(checkBeforeSend('I fainted on my run')).toEqual({ ok: false, topic: 'urgent' });
    expect(checkBeforeSend('I wet myself')).toEqual({ ok: true });
    expect(checkBeforeSend('My back hurts and I wet myself')).toEqual({
      ok: false,
      topic: 'urgent',
    });
  });
});
