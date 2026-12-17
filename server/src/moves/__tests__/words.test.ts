// wger's words made plain text: markup gone however it is written, steps used whole or not at all.

import { describe, expect, it } from 'vitest';

import { authorOf, STEP_MAX_CHARS, STEPS_MAX, stepsOf } from '../words.js';

describe('stepsOf', () => {
  it('gives each paragraph and list line, as text', () => {
    expect(stepsOf('<p>Stand tall.</p>\n<ol><li>1. Sit <strong>back</strong>.</li><li>Push&nbsp;up &amp; breathe.</li></ol>')).toEqual([
      'Stand tall.',
      'Sit back.',
      'Push up & breathe.',
    ]);
  });

  it('reads a line break, a list typed with dashes and a heading as a person would', () => {
    expect(stepsOf('Steps:<br>- Lie down.<br/>- Lift your hips.')).toEqual(['Lie down.', 'Lift your hips.']);
  });

  it('leaves no markup, written plainly, hidden, broken off or as character codes', () => {
    const tricks = [
      '<p>Stand.</p><script>alert(1)</script>',
      '<p onclick="x()">Stand.</p><style>p{}</style>',
      '<p>Stand.</p><!-- <b>no</b> -->',
      '<p>Stand.</p>&lt;script&gt;alert(1)&lt;/script&gt;',
      '<p>Stand.</p>&#60;img src=x onerror=alert(1)&#62;',
      '<p>Stand.</p>&#x3c;img src=x&#x3e;',
      '<<b>p>Stand.<</b>/p>',
      '<p>Stand.</p><script>never closed',
    ];
    for (const html of tricks) {
      const steps = stepsOf(html) ?? [];
      expect(steps.join('\n')).toContain('Stand.');
      expect(steps.join('\n')).not.toMatch(/[<>]|alert|onclick|onerror|script/);
    }
  });

  it('takes out characters that draw nothing or turn text round', () => {
    expect(stepsOf('<p>Sta​nd‮ up.\u0007</p>')).toEqual(['Stand up.']);
  });

  it('has none for empty words, too many lines, a line too long, a web address or far too much HTML', () => {
    expect(stepsOf('<p> </p>')).toBeNull();
    expect(stepsOf('<p>Go.</p>'.repeat(STEPS_MAX))).toHaveLength(STEPS_MAX);
    expect(stepsOf('<p>Go.</p>'.repeat(STEPS_MAX + 1))).toBeNull();
    expect(stepsOf(`<p>${'a'.repeat(STEP_MAX_CHARS + 1)}</p>`)).toBeNull();
    expect(stepsOf('<p>See https://example.test</p>')).toBeNull();
    expect(stepsOf('<p>See www.example.test</p>')).toBeNull();
    expect(stepsOf(`<p>Go.</p>${' '.repeat(10_001)}`)).toBeNull();
  });

  it.each(['Burns calories fast.', 'Great for fat loss.', 'Start with 20 kg.', 'Hold a 25 lb plate.', 'Good for your BMI.', 'cal​ories'])(
    'has none when a line breaks the book’s rules: %s',
    (line) => {
      expect(stepsOf(`<p>Stand tall.</p><p>${line}</p>`)).toBeNull();
    },
  );

  it('is quick on words made to be slow', () => {
    const started = Date.now();
    for (const piece of ['<', '<!--', '<script', '&#', '<p']) stepsOf(piece.repeat(Math.floor(10_000 / piece.length)));
    expect(Date.now() - started).toBeLessThan(2000);
  });
});

describe('authorOf', () => {
  it('is one line of plain text', () => {
    expect(authorOf(' <a href="https://x.test">Jo\nBloggs</a> ')).toBe('Jo Bloggs');
  });

  it('says wger contributors when nobody is named', () => {
    for (const none of [null, undefined, '', '  ', '<b></b>']) expect(authorOf(none)).toBe('wger contributors');
  });

  it('cuts a very long one, with an ellipsis', () => {
    const cut = authorOf('é'.repeat(400));
    expect([...cut]).toHaveLength(300);
    expect(cut.endsWith('…')).toBe(true);
  });
});
