// Late licence, a look a person can pick in Settings > Appearance: Warm plum, like a bar after hours: dry days teal, sessions orange, the crown gold.
// The palette as drawn, in the drawing's role names (look-palette.ts maps them onto the design
// file's names). a6 was added so six people have six fills, and unlit (the dot board's unlit dots,
// drawn in the line) so they can be lifted apart from the hairlines. A colour moved so a contrast
// test passes is in ADJUSTED with the drawn value and why; the palette below holds the drawn one.
// physio and sleep (PRD-003 US-304) were added after the drawing: chosen to read at AA on a coach's
// bubble and on a card, and to stand apart from the other coaches, a dry day, a session and the
// crown (src/styles/tokens/__tests__/coach-colours.test.ts).

import { withAdjusted, type Adjusted, type LookPalettes } from './look-palette';

const DRAWN: LookPalettes = Object.freeze({
  light: Object.freeze({
    page: '#F7EEF4',
    card: '#FFFFFF',
    raised: '#EFDFEA',
    line: '#E0CADA',
    unlit: '#E0CADA',
    ink: '#26112D',
    muted: '#68506F',
    session: '#D94610',
    dry: '#0A7681',
    crown: '#A36D00',
    auto: '#AB3C85',
    trainer: '#D94610',
    chef: '#47821B',
    physio: '#0257D0',
    sleep: '#6816A1',
    main: '#4A1F5C',
    onMain: '#FFFFFF',
    yes: '#0A7681',
    onYes: '#FFFFFF',
    hero: '#F1DCF2',
    you: '#FFE7DE',
    mine: '#6B3185',
    onMine: '#FFFFFF',
    a1: '#E6CFF0',
    a2: '#C2E6E9',
    a3: '#FFD4C3',
    a4: '#F6CBDF',
    a5: '#F5E0AE',
    a6: '#C6D8FF',
  }),
  dark: Object.freeze({
    page: '#150B1A',
    card: '#2E1B38',
    raised: '#442A52',
    line: '#5C3A6E',
    unlit: '#5C3A6E',
    ink: '#FCF3F8',
    muted: '#C5AECD',
    session: '#FF6F3C',
    dry: '#59D0D8',
    crown: '#FFC94A',
    auto: '#F79CCB',
    trainer: '#FF6F3C',
    chef: '#A4DC74',
    physio: '#7DB5FF',
    sleep: '#C487FF',
    main: '#FF6F3C',
    onMain: '#150B1A',
    yes: '#59D0D8',
    onYes: '#150B1A',
    hero: '#4D2963',
    you: '#4A2222',
    mine: '#7A3C96',
    onMine: '#FFFFFF',
    a1: '#7A3C96',
    a2: '#1F6F78',
    a3: '#B04418',
    a4: '#9B2F66',
    a5: '#7F5A0A',
    a6: '#2B56B8',
  }),
});

export const LATE_LICENCE_ADJUSTED: readonly Adjusted[] = Object.freeze([
  {
    scheme: 'light',
    role: 'session',
    drawn: '#D94610',
    now: '#D44410',
    why: 'words on the accent (a count badge) read at 4.5 to 1 in white',
  },
  {
    scheme: 'light',
    role: 'auto',
    drawn: '#AB3C85',
    now: '#A93B84',
    why: "the coach's name reads at 4.5 to 1 on its bubble (the raised fill) and on a card",
  },
  {
    scheme: 'light',
    role: 'trainer',
    drawn: '#D94610',
    now: '#B53B0D',
    why: "the coach's name reads at 4.5 to 1 on its bubble (the raised fill) and on a card",
  },
  {
    scheme: 'light',
    role: 'chef',
    drawn: '#47821B',
    now: '#3E7117',
    why: "the coach's name reads at 4.5 to 1 on its bubble (the raised fill) and on a card",
  },
  {
    scheme: 'dark',
    role: 'trainer',
    drawn: '#FF6F3C',
    now: '#FF713F',
    why: "the coach's name reads at 4.5 to 1 on its bubble (the raised fill) and on a card",
  },
  {
    scheme: 'dark',
    role: 'you',
    drawn: '#4A2222',
    now: '#411E1E',
    why: 'the "You" chip\'s words (the accent at 10 % over your row) read at 4.5 to 1',
  },
  {
    scheme: 'light',
    role: 'unlit',
    drawn: '#E0CADA',
    now: '#D5BFD0',
    why: 'an unlit dot stands 1.3 to 1 on the week card and on a card (drawn in the line)',
  },
  {
    scheme: 'dark',
    role: 'unlit',
    drawn: '#5C3A6E',
    now: '#603F72',
    why: 'an unlit dot stands 1.3 to 1 on the week card and on a card (drawn in the line)',
  },
]);

export const LATE_LICENCE: LookPalettes = withAdjusted(DRAWN, LATE_LICENCE_ADJUSTED);
