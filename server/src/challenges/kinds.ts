// The week's challenges (PRD-002 US-206), in the fixed order the owner's swap walks. Each is done from
// check-ins alone; dry days are never a challenge (a slip is nobody's business). Nothing here scores:
// a challenge is for bragging rights, and the week score stays out of 14.
//
//   early_bird       two sessions that start before 08:00
//   lunch_break      two sessions that start from 11:30 to 14:00
//   weekend_double   a session on Saturday and on Sunday
//   mix_it_up        three different kinds of session
//   long_one         one session of an hour or more
//   four_days        sessions on four days
//   back_to_back     sessions two days running
//   out_the_door     two sessions out of a run, a walk or a cycle
//   everyone_trains  everyone in the group trains at least once (done by the group)

export const CHALLENGE_KINDS = [
  'early_bird',
  'lunch_break',
  'weekend_double',
  'mix_it_up',
  'long_one',
  'four_days',
  'back_to_back',
  'out_the_door',
  'everyone_trains',
] as const;

export type ChallengeKind = (typeof CHALLENGE_KINDS)[number];

/** The one challenge the group does together. */
export const GROUP_KIND: ChallengeKind = 'everyone_trains';
