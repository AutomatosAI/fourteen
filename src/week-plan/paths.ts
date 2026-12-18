// The week screen's path, on Today's stack: /today/week?week={Monday}. Read back by the dinners'
// weekParam (src/dinners/week.ts), which takes nothing but a Monday. Pure.

import { routes } from '../navigation/routes';

export function weekPath(week: string): string {
  return `${routes.week}?week=${encodeURIComponent(week)}`;
}
