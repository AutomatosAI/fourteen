// User-facing copy for the weight choice and Share as percent (US-109, US-303; PRD-003 section 8),
// word for word as the PRD has it where it has it: "Your group sees the percent. Nobody sees your
// weight, and we never hold it." and "−2.4% since 1 May. On the board: −1.6%. At most 1% a week
// counts." No praise, no body talk: a figure, and what the board counts.

import { deviceWord } from '../layout/device';

export const WEIGHT_SHARE_COPY = Object.freeze({
  title: 'Weight',
  /** With several groups (PRD-003 US-301): the group the choice is about. */
  forGroup: (group: string) => `For ${group}. Each group has its own.`,
  detail: `Your weight in kilos never leaves this ${deviceWord()}.`,
  detailShared: `Your weight in kilos never leaves this ${deviceWord()}. Your group sees the percent.`,
  off: 'Off',
  onlyMe: 'Only me',
  share: 'Share as percent',
  choiceLabel: 'Weight: off, only me, or share as percent',
  /** The two figures the person sees while sharing. */
  both: (percent: string, since: string, counts: string) =>
    `${percent} since ${since}. On the board: ${counts}. At most 1% a week counts.`,
  boardOnly: (counts: string) =>
    `On the board: ${counts}. At most 1% a week counts. Add your weights here to keep it up to date.`,
  notOnBoardYet: (percent: string, since: string) =>
    `${percent} since ${since}. It goes on the board once the server has it.`,
  sheetTitle: 'Share as percent',
  sheetLead: 'Your group sees the percent. Nobody sees your weight, and we never hold it.',
  previewHead: 'Your group will see this on the weight board',
  /** The row as the group would see it this week: "Sam −1.0%". */
  previewRow: (name: string, counts: string) => `${name}  ${counts}`,
  you: 'You',
  previewNote: (percent: string, counts: string) =>
    `Your change is ${percent}. The board starts from 0 this week and counts at most 1% a week, so it shows ${counts} for now.`,
  noCrown:
    'There’s no crown, push or chat line for it, and the coaches and the round-up are never told.',
  needsWeights: 'Add your starting weight and today’s first. Nothing is sent until there are both.',
  needsSeason: 'You can share it while the season is running.',
  turnOn: 'Share as percent',
  notNow: 'Not now',
  started: 'Your group sees the percent now.',
  notInSeason: 'The season isn’t running, so there’s nothing to share yet.',
  stopped: 'Stopped. Your group no longer sees the percent.',
  couldNotStop:
    'Couldn’t stop sharing, so nothing changed. Your group still sees the percent. Try again.',
});
