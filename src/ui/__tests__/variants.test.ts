// The primitives' logic against the handoff and the tokens: every variant, size and state names a
// token that exists in Fourteen Light and Dark, no reachable text is below 11 pt (D38), counts and
// plurals read right, and an error shows only the taxonomy's copy. The template's status pips (the
// board's column dots and their words) went with the board and StatusPip.

import { describe, expect, it } from 'vitest';

import { ApiError, type ApiErrorKind } from '../../api/errors';
import { API_ERROR_COPY } from '../../api/strings';
import { STUDIO_CONTROLS } from '../../styles/controls';
import { tokensFor, type ColourName, type Tokens } from '../../styles/tokens';
import { MIN_TEXT_SIZE, STUDIO_TYPE, type TypeScale } from '../../styles/type';
import { UI_COPY } from '../strings';
import { tint } from '../paint';
import {
  BUTTON_VARIANTS,
  FIELD_LINE_MOST,
  TEXT_TONES,
  TONES,
  badgeText,
  buttonPaint,
  cardPaint,
  countPhrase,
  defaultTone,
  errorCopy,
  fieldNote,
  fieldPaint,
  offPaint,
  pillPaint,
  pluralForm,
  segmentInk,
  textFace,
  textRole,
  tonePaint,
  type TextLevel,
  type TextVariant,
} from '../variants';

const LIGHT = tokensFor('classic', 'light');
const DARK = tokensFor('classic', 'dark');
const SCHEMES: readonly Tokens[] = [LIGHT, DARK];
const HEX = /^#[0-9A-F]{6}([0-9A-F]{2})?$/;
const VARIANTS: readonly TextVariant[] = ['title', 'body', 'mono', 'eyebrow', 'thread'];
const LEVELS: readonly (TextLevel | undefined)[] = [undefined, 1, 2, 3, 4, 5, 6];

function expectColour(tokens: Tokens, key: string) {
  expect(tokens.colours[key as ColourName], key).toMatch(HEX);
}

describe('text roles', () => {
  it('maps Title and Body levels 1–6 onto the scale, level 1 by default', () => {
    expect(textRole('title')).toBe('title1');
    expect(textRole('title', 4)).toBe('title4');
    expect(textRole('title', 6)).toBe('title6');
    expect(textRole('body')).toBe('body1');
    expect(textRole('body', 5)).toBe('body5');
  });

  it('reads Mono as the label, or a figure with a level (clamped to 1–3)', () => {
    expect(textRole('mono')).toBe('label');
    expect(textRole('mono', 1)).toBe('figure1');
    expect(textRole('mono', 3)).toBe('figure3');
    expect(textRole('mono', 6)).toBe('figure3');
  });

  it('has one Eyebrow whatever the level, and the thread’s words with its two headings (D72)', () => {
    expect([textRole('eyebrow'), textRole('eyebrow', 3)]).toEqual(['eyebrow', 'eyebrow']);
    const thread = ([undefined, 1, 2, 3, 6] as const).map((level) => textRole('thread', level));
    expect(thread).toEqual(['thread', 'threadTitle1', 'threadTitle2', 'thread', 'thread']);
  });

  it('never reaches text below 11 pt (D38)', () => {
    for (const variant of VARIANTS) {
      for (const level of LEVELS) {
        const role = textRole(variant, level);
        expect(STUDIO_TYPE[role].fontSize, `${variant} ${level}`).toBeGreaterThanOrEqual(
          MIN_TEXT_SIZE,
        );
      }
    }
  });

  it('paints every tone from a token in Light and Dark; eyebrows are muted by default', () => {
    for (const tokens of SCHEMES) {
      for (const key of Object.values(TEXT_TONES)) expectColour(tokens, key);
    }
    expect(VARIANTS.map(defaultTone).join()).toBe('default,default,default,muted,default');
  });
});

describe('text faces', () => {
  const type: TypeScale = LIGHT.type;

  it('is the scale itself with no override', () => {
    expect(textFace(type, 'body1')).toBe(type.body1);
    expect(textFace(type, 'title2', {})).toBe(type.title2);
  });

  it('takes a bundled weight (Inter 500 and 600 for reading text and controls)', () => {
    expect(textFace(type, 'body5', { weight: 500 }).fontFamily).toBe('Inter-Medium');
    expect(textFace(type, 'body5', { weight: 600 }).fontFamily).toBe('Inter-SemiBold');
    expect(textFace(type, 'body5', { weight: 500 }).fontSize).toBe(type.body5.fontSize);
  });

  it("falls back to the role's face for one the app doesn't bundle (no italic), never throwing", () => {
    expect(textFace(type, 'title1', { weight: 700 })).toBe(type.title1);
    expect(textFace(type, 'title4', { italic: true })).toBe(type.title4);
    expect(textFace(type, 'body1', { italic: true })).toBe(type.body1);
  });
});

describe('buttons', () => {
  it('paints the main key in the look’s own main colour, raised, with the ink made for it', () => {
    for (const tokens of SCHEMES) {
      const { colours, depth, relief } = tokens;
      expect(buttonPaint(tokens, 'primary')).toEqual({
        backgroundColor: colours.primary,
        borderColor: colours.primary,
        borderStyle: 'solid',
        color: colours.primaryForeground,
        boxShadow: depth.key,
      });
      expect(buttonPaint(tokens, 'primary', { pressed: true })).toMatchObject({
        backgroundColor: relief.mainKeyHeld,
        color: colours.primaryForeground,
        boxShadow: depth.keyHeld,
      });
    }
  });

  it('paints outline and secondary as a plain key, sunk while it is held', () => {
    const { colours, depth, relief } = LIGHT;
    for (const variant of ['outline', 'secondary'] as const) {
      expect(buttonPaint(LIGHT, variant)).toEqual({
        backgroundColor: relief.key,
        borderColor: colours.border,
        borderStyle: 'solid',
        color: colours.foreground,
        boxShadow: depth.key,
      });
      expect(buttonPaint(LIGHT, variant, { pressed: true })).toMatchObject({
        backgroundColor: relief.keyHeld,
        boxShadow: depth.keyHeld,
      });
    }
  });

  it('draws the quiet key as words alone until it is held', () => {
    expect(buttonPaint(LIGHT, 'ghost')).toMatchObject({
      backgroundColor: 'transparent',
      borderColor: 'transparent',
      color: LIGHT.colours.mutedForeground,
      boxShadow: [],
    });
    expect(buttonPaint(LIGHT, 'ghost', { pressed: true })).toEqual(
      buttonPaint(LIGHT, 'outline', { pressed: true }),
    );
  });

  it('lays a button that is off flat with a dashed line, and ignores a press on it', () => {
    for (const tokens of SCHEMES) {
      for (const variant of BUTTON_VARIANTS) {
        const off = buttonPaint(tokens, variant, { disabled: true, pressed: true });
        expect(off).toEqual(offPaint(tokens));
        expect(off).toMatchObject({ borderStyle: 'dashed', boxShadow: [] });
      }
    }
  });

  it('sizes sm at 30 and md at 40, with labels from the scale at 11 pt or more', () => {
    expect(STUDIO_CONTROLS.button.sm.height).toBe(30);
    expect(STUDIO_CONTROLS.button.md.height).toBe(40);
    for (const size of Object.values(STUDIO_CONTROLS.button)) {
      expect(LIGHT.spacing[size.paddingX]).toBeGreaterThan(0);
      expect(LIGHT.spacing[size.gap]).toBeGreaterThan(0);
      const role = textRole('body', size.level);
      expect(STUDIO_TYPE[role].fontSize).toBeGreaterThanOrEqual(MIN_TEXT_SIZE);
    }
    expect(STUDIO_TYPE[textRole('body', STUDIO_CONTROLS.button.md.level)].fontSize).toBe(14);
    expect(STUDIO_TYPE[textRole('body', STUDIO_CONTROLS.button.sm.level)].fontSize).toBe(12);
  });

  it('sizes icon buttons 30, 36 and 42 with the icon inside the box', () => {
    expect(Object.values(STUDIO_CONTROLS.iconButton).map((s) => s.box)).toEqual([30, 36, 42]);
    for (const { box, icon } of Object.values(STUDIO_CONTROLS.iconButton))
      expect(icon).toBeLessThan(box);
  });
});

describe('cards, pills and segments', () => {
  it('presses a card to the hover ground and border', () => {
    const { colours } = LIGHT;
    expect(cardPaint(colours, false)).toEqual({
      backgroundColor: colours.card,
      borderColor: colours.border,
    });
    expect(cardPaint(colours, true)).toEqual({
      backgroundColor: colours.ccHover,
      borderColor: colours.ccHoverBorder,
    });
  });

  it('paints a chosen filter pill as a key in solid ink and an idle one as a plain key', () => {
    for (const tokens of SCHEMES) {
      const { colours, depth, relief } = tokens;
      expect(pillPaint(tokens, true)).toEqual({
        backgroundColor: colours.foreground,
        borderColor: colours.foreground,
        borderStyle: 'solid',
        color: colours.card,
        boxShadow: depth.key,
      });
      expect(pillPaint(tokens, false)).toEqual({
        backgroundColor: relief.key,
        borderColor: colours.border,
        borderStyle: 'solid',
        color: colours.foreground,
        boxShadow: depth.key,
      });
      expect(pillPaint(tokens, false, { pressed: true })).toMatchObject({
        backgroundColor: relief.keyHeld,
        boxShadow: depth.keyHeld,
      });
      // pressing a chosen pill again changes nothing, so it draws no press
      expect(pillPaint(tokens, true, { pressed: true })).toEqual(pillPaint(tokens, true));
      expect(pillPaint(tokens, true, { disabled: true })).toEqual(offPaint(tokens));
    }
  });

  it('writes the chosen part of a switch in the main ink and the rest quieter', () => {
    const { colours } = DARK;
    expect(segmentInk(colours, true)).toBe(colours.foreground);
    expect(segmentInk(colours, false)).toBe(colours.mutedForeground);
  });

  it('tints the reason chip with the accent at 10 %, its words in the strong ink (accent.ts)', () => {
    const { colours } = LIGHT;
    expect(tonePaint(colours, 'accent')).toEqual({
      backgroundColor: tint(colours.accent, 0.1),
      color: colours.primary,
    });
    expect(tonePaint(colours, 'success').color).toBe(colours.olive);
    expect(tonePaint(colours, 'muted').backgroundColor).toBe(tint(colours.muted, 1));
    for (const tokens of SCHEMES) {
      for (const tone of Object.values(TONES)) {
        expectColour(tokens, tone.ink);
        expectColour(tokens, tone.fill);
      }
    }
  });
});

describe('counts and plurals', () => {
  it('hides the badge at nothing and caps it at 99+', () => {
    for (const nothing of [0, -1, Number.NaN, Number.POSITIVE_INFINITY]) {
      expect(badgeText(nothing)).toBeNull();
    }
    expect(badgeText(1)).toBe('1');
    expect(badgeText(3.7)).toBe('3');
    expect(badgeText(99)).toBe('99');
    expect(badgeText(100)).toBe('99+');
    expect(badgeText(12, 9)).toBe('9+');
  });

  it('pluralises the English way', () => {
    const forms = { one: 'question', other: 'questions' };
    expect(pluralForm(1, forms)).toBe('question');
    expect(pluralForm(0, forms)).toBe('questions');
    expect(pluralForm(2, forms)).toBe('questions');
    expect(countPhrase(1, { one: 'agent working', other: 'agents working' })).toBe(
      '1 agent working',
    );
    expect(countPhrase(6, forms)).toBe('6 questions');
  });
});

describe('text fields', () => {
  it('is a well with an edge line at rest', () => {
    const { colours, depth, relief } = LIGHT;
    expect(fieldPaint(LIGHT)).toEqual({
      backgroundColor: relief.well,
      borderColor: relief.edge,
      borderStyle: 'solid',
      borderWidth: 1,
      color: colours.foreground,
      placeholder: colours.mutedForeground,
      boxShadow: depth.well,
    });
  });

  it('in use, draws a 2 pt line in the ring colour', () => {
    expect(fieldPaint(LIGHT, { focused: true })).toMatchObject({
      borderColor: LIGHT.colours.ring,
      borderWidth: FIELD_LINE_MOST,
    });
  });

  it('keeps a wrong field in the warning ink even in use, and lies flat when it is off', () => {
    const wrong = fieldPaint(DARK, { focused: true, invalid: true });
    expect(wrong).toMatchObject({ borderColor: DARK.colours.warnInk, borderWidth: 2 });
    expect(fieldPaint(DARK, { focused: true, disabled: true })).toMatchObject(offPaint(DARK));
  });

  it('puts the error under the field before the helper', () => {
    expect(fieldNote('Required', 'Shown to your team')).toEqual({
      text: 'Required',
      tone: 'warning',
    });
    expect(fieldNote(undefined, 'Shown to your team')).toEqual({
      text: 'Shown to your team',
      tone: 'muted',
    });
    expect(fieldNote(undefined, undefined)).toBeNull();
  });
});

describe('error states', () => {
  const KINDS = Object.keys(API_ERROR_COPY) as ApiErrorKind[];

  it("shows each kind in the taxonomy's own words", () => {
    for (const kind of KINDS) {
      const copy = errorCopy(new ApiError(kind, { status: 500 }));
      expect(copy.title).toBe(UI_COPY.errorTitle);
      expect(copy.message).toBe(API_ERROR_COPY[kind]);
    }
  });

  it('offers a retry only where one can help (not auth, forbidden or not found)', () => {
    const retryable = KINDS.filter((kind) => errorCopy(new ApiError(kind)).canRetry);
    expect(retryable.sort()).toEqual(
      ['conflict', 'invalid_response', 'limit', 'network', 'server', 'stream'].sort(),
    );
  });

  it("never shows the server's internals; a conflict shows the server's own words", () => {
    const leaky = new ApiError('server', {
      status: 500,
      code: 'E_TRACE',
      serverMessage: 'Traceback at /api/v1/tasks',
    });
    expect(errorCopy(leaky).message).toBe(API_ERROR_COPY.server);
    const waitlist = new ApiError('conflict', { status: 409, serverMessage: "You're on the list" });
    expect(errorCopy(waitlist).message).toBe("You're on the list");
  });

  it('treats a non-API failure as the server copy, with a retry', () => {
    expect(errorCopy(new Error('boom'))).toEqual({
      title: UI_COPY.errorTitle,
      message: API_ERROR_COPY.server,
      canRetry: true,
    });
  });
});
