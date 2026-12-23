// User-facing copy for the group's goal (PRD-004 US-410). Tracking only, and every place it is set
// or added to says so: the app holds and moves no money. A goal's title is the owner's own words, so
// a sentence never leans on how it begins. Figures come from the server or the phone, as they are.

import { APP_NAME } from '../brand/strings';
import { moneyWords } from '../drinks/strings';
import { deviceWord } from '../layout/device';
import { onlyOnAPad } from '../layout/here';

const TRACKING = `Tracking only. ${APP_NAME} holds no money and moves none.`;

export const GOAL_COPY = Object.freeze({
  heading: 'What we’re saving for',
  tracking: TRACKING,
  total: (sign: string, total: number) => moneyWords(sign, total),
  of: (sign: string, target: number) => `of ${moneyWords(sign, target)}`,
  kept: 'kept between us',
  adding: (people: number) => {
    if (people === 0) return 'Nobody is adding to it yet.';
    return `${people} ${people === 1 ? 'person is' : 'people are'} adding to it.`;
  },
  reached: 'You’ve kept enough between you.',
  /** What the bar says to VoiceOver and TalkBack: "Porto trip: €230 of €500 kept. 4 people…". */
  label: (title: string, total: string, target: string | null, people: string) =>
    `${title}: ${total}${target === null ? '' : ` ${target}`} kept. ${people}`,
});

/** The owner's part, in Group settings. */
export const GOAL_OWNER_COPY = Object.freeze({
  card: 'The goal',
  none: 'Set a goal',
  noneNote: 'Something you’re saving for with the money your dry days keep.',
  tapToChange: 'Tap to change',
  noTarget: 'No figure to reach',
  toReach: (sign: string, target: number) => `${moneyWords(sign, target)} to reach`,

  sheetNew: 'Set a goal',
  sheetChange: 'Change the goal',
  lead: 'One a season. Anybody doing dry days can add the money they’ve kept. The group sees the total and how many add to it.',
  title: 'What it’s for',
  titlePlaceholder: 'Porto trip',
  titleNeeded: 'Say what it’s for.',
  titleTooLong: 'Up to 40 characters.',
  titleOneLine: 'Keep it on one line.',
  currency: 'Money',
  currencyWarning:
    'Another money sign takes everybody’s figure out of the total. Each person turns it on again.',
  target: 'A figure to reach',
  targetHelper: 'A whole number up to 100,000. Leave it empty for none.',
  targetProblem: 'Type a whole number from 1 to 100,000, or leave it empty.',
  save: 'Save the goal',
  saved: 'Goal saved.',
  remove: 'Take the goal away',
  removeTitle: (title: string) => `Take ${title} away?`,
  removeBody: 'The goal goes, with every figure in its total. Nobody’s dry days change.',
  removeGo: 'Take it away',
  removed: 'The goal is gone.',
  cancel: 'Cancel',
});

/** The member's part, in What the group sees. */
export const GOAL_SHARE_COPY = Object.freeze({
  title: 'Add my money kept',
  detail: (goal: string) =>
    `To ${goal}. One figure, worked out on this ${deviceWord()} from your dry days. Nobody sees your figure, your drinks or what one costs.`,
  detailNoGoal: `One figure, worked out on this ${deviceWord()} from your dry days.`,
  forGroup: (name: string) => `For ${name}`,
  money: 'Your money kept',

  sheetTitle: 'Add my money kept',
  previewHead: 'The group sees',
  preview: (title: string, total: string, people: number) =>
    people === 1
      ? `${title}, ${total} kept by 1 of you`
      : `${title}, ${total} kept between ${people} of you`,
  onlyTotal: 'Only the total. Nobody sees your figure, your drinks or what one costs.',
  yours: (money: string) =>
    `Your figure now: ${money}. It goes again, quietly, each time it changes.`,
  alone: 'You’d be the only one adding, so the total would be your figure.',
  moves:
    'The total moves when yours does, so somebody who watches it could work out what you added.',
  turnOn: 'Add it',
  notNow: 'Not now',

  notDry:
    'This counts your dry days, and you’re not doing them. You can change that in Your targets.',
  noUsualWeek: `First say what a usual week was. It stays on this ${deviceWord()}${onlyOnAPad()}.`,
  setUsualWeek: 'Set a usual week',
  differs: (yours: string, goal: string) =>
    `Your money is in ${yours} and this goal is in ${goal}, so nothing is sent.`,
  changeUsualWeek: 'Change your usual week',
  currencyChanged: 'The goal’s money sign has changed. Check it, then try again.',
  reading: 'Reading your dry days…',
  noSignal: 'Your dry days haven’t loaded. Try again when you have a signal.',

  on: 'Your money kept is in the total.',
  off: 'Your figure is out of the total.',
  couldNotStop:
    'That didn’t go through. Your figure is still in the total. Try again when you’re online.',

  /** Notes under the switch while it is on. */
  onAlone: 'You’re the only one adding, so the total is your figure.',
  steppedBack: 'You’ve stepped back, so your figure isn’t in the total for now.',
  staleUsualWeek: `This ${deviceWord()} has no usual week, so your figure stays as it was last sent. Set one up, or turn this off.`,
  staleNotDry: 'You’re not doing dry days, so your figure stays as it was last sent.',
  staleCurrency: (yours: string, goal: string) =>
    `Your money is in ${yours} and this goal is in ${goal}, so your figure stays as it was last sent.`,
});

/** Words for each refusal, by the server's code (docs/api.md, The group's goal). */
export const GOAL_REFUSALS = Object.freeze({
  ownerOnly: 'Only the group’s owner can change the goal.',
  noGoal: 'The group has no goal now.',
  noGroup: 'You’re not in this group any more.',
});

/** The goal's lines on the timeline: never an amount. */
export const GOAL_LINE_COPY = Object.freeze({
  set: (title: string) => `The group has a goal: ${title}.`,
  reached: (title: string) => `${title}: you’ve kept enough between you.`,
});
