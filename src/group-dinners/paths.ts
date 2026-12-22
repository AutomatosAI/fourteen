// The app paths of a group's dinners: the week's (/group/dinners?week={Monday}) and one night's
// recipe (the same page with &day={day}), about the group on screen. Read back with
// src/dinners/week.ts (weekParam, nightParam). Pure.

import type { Night } from '../dinners/content';
import { routes } from '../navigation/routes';

export function groupDinnersPath(week: string): string {
  return `${routes.groupDinners}?week=${encodeURIComponent(week)}`;
}

export function groupDinnerPath(week: string, night: Night): string {
  return `${groupDinnersPath(week)}&day=${night}`;
}
