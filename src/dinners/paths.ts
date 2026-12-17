// The app paths of the dinners: the week's (/coaches/dinners?week={Monday}) and one night's recipe
// (/coaches/dinners/{day}?week={Monday}), of the dinners kept or of the draft. Read back in week.ts.
// Pure.

import { routes } from '../navigation/routes';
import type { Night } from './content';

export function dinnersPath(week: string): string {
  return `${routes.dinners}?week=${encodeURIComponent(week)}`;
}

export function dinnerPath(week: string, night: Night, of: 'kept' | 'draft'): string {
  return `${routes.dinners}/${night}?week=${encodeURIComponent(week)}&of=${of}`;
}
