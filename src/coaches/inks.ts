// Each coach's colour, for its name (and its disc, where one is drawn): a role of its own in every
// look (src/styles/tokens/fourteen-roles.ts). The name is always drawn with it, so nothing is said
// by colour alone. Pure.

import type { TextRole } from '../styles/tokens';
import type { Coach } from './coaches';

export const COACH_INK: Readonly<Record<Coach, TextRole>> = Object.freeze({
  auto: 'coachAuto',
  trainer: 'coachTrainer',
  chef: 'coachChef',
  physio: 'coachPhysio',
  sleep: 'coachSleep',
});
