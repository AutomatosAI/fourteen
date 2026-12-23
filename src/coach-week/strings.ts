// User-facing copy for "Let coaches see my week" (US-305; PRD-003 section 8): the switch under
// Health in Settings, who the coaches are run by, the list of what would go today, by name, the
// thread's "Sees your week", and that what a coach says back is kept and may mention a figure. Plain
// words: averages, never a verdict on a figure, never weight.

import { deviceWord } from '../layout/device';

export const COACH_WEEK_COPY = Object.freeze({
  title: 'Let coaches see my week',
  detailOff: 'Off. Nothing from Health goes to the coaches.',
  detailOn: 'Auto, Trainer, Physio and Sleep get your week’s averages with each message.',
  lead: 'Auto, Trainer, Physio and Sleep get these with each message you send them in private. Not Chef, not the pint button, and never the group.',
  /** Who gets it, by name (words.ts runByLine adds the companies' models). */
  runBy: 'The coaches are AI, run by Automatos AI',
  todayHead: 'This is what they would get today',
  sessions: (count: number, minutes: string) =>
    `Sessions: ${count} in the last 7 days, ${minutes} minutes in all`,
  sleep: (hours: string) => `Hours asleep: ${hours} a night, on average`,
  restingHeart: (beats: string) => `Resting heart rate: ${beats}, on average`,
  steps: (steps: string) => `Steps: ${steps} a day, on average`,
  notRead: (what: string) => `${what}: not sent. This ${deviceWord()} doesn’t read it for you.`,
  names: Object.freeze({
    sessions: 'Sessions',
    sleep: 'Hours asleep',
    restingHeart: 'Resting heart rate',
    steps: 'Steps',
  }),
  nothing: `Nothing yet: this ${deviceWord()} reads none of these for you. Turn them on in Settings and on Me.`,
  reading: 'Reading…',
  never: 'Averages only: never a single reading, a time or a place, and never your weight.',
  kept: 'They’re used for that one reply and not kept. What a coach says back is kept, like every reply, and may mention a figure.',
  switchTitle: 'Let coaches see my week',
  done: 'Done',
  bar: 'Sees your week',
  consentNeeded: 'That needs your yes first. It’s off now; turn it on again to see the new lines.',
});
