// Racing green, a look a person can pick in Settings > Appearance: Dark club green with cream words: dry days pale blue, sessions orange, the crown gold.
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
    page: '#EDF2EA',
    card: '#FFFFFF',
    raised: '#DFE9DD',
    line: '#CBDACC',
    unlit: '#CBDACC',
    ink: '#0B231B',
    muted: '#4A6055',
    session: '#D34E0B',
    dry: '#14769E',
    crown: '#A06D00',
    auto: '#0B231B',
    trainer: '#D34E0B',
    chef: '#2B8242',
    physio: '#A50092',
    sleep: '#4224BF',
    main: '#0F4A38',
    onMain: '#FFFFFF',
    yes: '#14769E',
    onYes: '#FFFFFF',
    hero: '#D8EBDD',
    you: '#FFE8DA',
    mine: '#175A45',
    onMine: '#FFFFFF',
    a1: '#C3E3D3',
    a2: '#C8DFF0',
    a3: '#FFD5BF',
    a4: '#E0D3F0',
    a5: '#F3E2AA',
    a6: '#F6CBDF',
  }),
  dark: Object.freeze({
    page: '#061711',
    card: '#0E2B22',
    raised: '#184035',
    line: '#265648',
    unlit: '#265648',
    ink: '#F6F2E4',
    muted: '#A9C0B4',
    session: '#FF7A33',
    dry: '#8AD4F5',
    crown: '#FFCB47',
    auto: '#F6F2E4',
    trainer: '#FF7A33',
    chef: '#9BE08A',
    physio: '#FEACC5',
    sleep: '#B399FB',
    main: '#FF7A33',
    onMain: '#061711',
    yes: '#8AD4F5',
    onYes: '#061711',
    hero: '#134536',
    you: '#3A2C18',
    mine: '#1F6B54',
    onMine: '#FFFFFF',
    a1: '#1F6B54',
    a2: '#2C5E86',
    a3: '#A8461A',
    a4: '#6B4A8E',
    a5: '#7E6208',
    a6: '#9B2F66',
  }),
});

export const RACING_GREEN_ADJUSTED: readonly Adjusted[] = Object.freeze([
  {
    scheme: 'light',
    role: 'session',
    drawn: '#D34E0B',
    now: '#CE4C0B',
    why: 'words on the accent (a count badge) read at 4.5 to 1 in white',
  },
  {
    scheme: 'light',
    role: 'trainer',
    drawn: '#D34E0B',
    now: '#B34209',
    why: "the coach's name reads at 4.5 to 1 on its bubble (the raised fill) and on a card",
  },
  {
    scheme: 'light',
    role: 'chef',
    drawn: '#2B8242',
    now: '#27753B',
    why: "the coach's name reads at 4.5 to 1 on its bubble (the raised fill) and on a card",
  },
  {
    scheme: 'dark',
    role: 'trainer',
    drawn: '#FF7A33',
    now: '#FF7D38',
    why: "the coach's name reads at 4.5 to 1 on its bubble (the raised fill) and on a card",
  },
  {
    scheme: 'dark',
    role: 'you',
    drawn: '#3A2C18',
    now: '#382B17',
    why: 'the "You" chip\'s words (the accent at 10 % over your row) read at 4.5 to 1',
  },
  {
    scheme: 'light',
    role: 'unlit',
    drawn: '#CBDACC',
    now: '#BDCDBF',
    why: 'an unlit dot stands 1.3 to 1 on the week card and on a card (drawn in the line)',
  },
  {
    scheme: 'dark',
    role: 'unlit',
    drawn: '#265648',
    now: '#29584A',
    why: 'an unlit dot stands 1.3 to 1 on the week card and on a card (drawn in the line)',
  },
]);

export const RACING_GREEN: LookPalettes = withAdjusted(DRAWN, RACING_GREEN_ADJUSTED);
