// Night match, a look a person can pick in Settings > Appearance: Deep navy under floodlights: dry days water blue, sessions orange, the crown gold.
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
    page: '#EBF0FA',
    card: '#FFFFFF',
    raised: '#DFE7F6',
    line: '#CDD8ED',
    unlit: '#CDD8ED',
    ink: '#0C1430',
    muted: '#4F5A78',
    session: '#DE4C0A',
    dry: '#0A78BE',
    crown: '#B07400',
    auto: '#6448D6',
    trainer: '#DE4C0A',
    chef: '#1B8552',
    physio: '#BE037D',
    sleep: '#68386B',
    main: '#0C1430',
    onMain: '#FFFFFF',
    yes: '#0A78BE',
    onYes: '#FFFFFF',
    hero: '#DCE8FF',
    you: '#FFE9DE',
    mine: '#2450B0',
    onMine: '#FFFFFF',
    a1: '#C6D8FF',
    a2: '#E5D0F7',
    a3: '#FFD3BF',
    a4: '#C4EBD8',
    a5: '#F7E1AE',
    a6: '#C2E6E9',
  }),
  dark: Object.freeze({
    page: '#090E1F',
    card: '#1A2446',
    raised: '#28355F',
    line: '#354476',
    unlit: '#354476',
    ink: '#F3F6FF',
    muted: '#A9B4D4',
    session: '#FF6A2B',
    dry: '#4CC4FF',
    crown: '#FFC83D',
    auto: '#B7A4FF',
    trainer: '#FF6A2B',
    chef: '#5FD99A',
    physio: '#FFABB7',
    sleep: '#FE6DE4',
    main: '#FF6A2B',
    onMain: '#090E1F',
    yes: '#4CC4FF',
    onYes: '#090E1F',
    hero: '#1D3470',
    you: '#3A2430',
    mine: '#2B56B8',
    onMine: '#FFFFFF',
    a1: '#2B56B8',
    a2: '#7A3FA6',
    a3: '#B5451A',
    a4: '#1F7A57',
    a5: '#8A5A00',
    a6: '#1F6F78',
  }),
});

export const NIGHT_MATCH_ADJUSTED: readonly Adjusted[] = Object.freeze([
  {
    scheme: 'light',
    role: 'session',
    drawn: '#DE4C0A',
    now: '#CF4709',
    why: 'words on the accent (a count badge) read at 4.5 to 1 in white',
  },
  {
    scheme: 'light',
    role: 'trainer',
    drawn: '#DE4C0A',
    now: '#B73F08',
    why: "the coach's name reads at 4.5 to 1 on its bubble (the raised fill) and on a card",
  },
  {
    scheme: 'light',
    role: 'chef',
    drawn: '#1B8552',
    now: '#187649',
    why: "the coach's name reads at 4.5 to 1 on its bubble (the raised fill) and on a card",
  },
  {
    scheme: 'dark',
    role: 'trainer',
    drawn: '#FF6A2B',
    now: '#FF773D',
    why: "the coach's name reads at 4.5 to 1 on its bubble (the raised fill) and on a card",
  },
  {
    scheme: 'dark',
    role: 'you',
    drawn: '#3A2430',
    now: '#35212C',
    why: 'the "You" chip\'s words (the accent at 10 % over your row) read at 4.5 to 1',
  },
  {
    scheme: 'light',
    role: 'unlit',
    drawn: '#CDD8ED',
    now: '#C0CBE1',
    why: 'an unlit dot stands 1.3 to 1 on the week card and on a card (drawn in the line)',
  },
  {
    scheme: 'dark',
    role: 'unlit',
    drawn: '#354476',
    now: '#3A487A',
    why: 'an unlit dot stands 1.3 to 1 on the week card and on a card (drawn in the line)',
  },
]);

export const NIGHT_MATCH: LookPalettes = withAdjusted(DRAWN, NIGHT_MATCH_ADJUSTED);
