// The app path of one move of the library: /coaches/moves/{id}, wger's number for it in the copy;
// and the route's one parameter read back. Pure.

import { routes } from '../navigation/routes';

/** The largest number a move has (a Postgres integer, as the server keeps it). */
export const MOVE_ID_MOST = 2_147_483_647;

export function libraryMovePath(id: number): string {
  return `${routes.moves}/${id}`;
}

/** The move route's parameter: a whole number from 1, or null for anything else. */
export function libraryMoveParam(params: Readonly<Record<string, string | string[] | undefined>>) {
  const id = params['id'];
  if (typeof id !== 'string' || !/^[1-9]\d{0,9}$/.test(id)) return null;
  const number = Number(id);
  return number <= MOVE_ID_MOST ? number : null;
}

/** The move a path names (libraryMovePath's inverse), or null for any other path. */
export function libraryMoveOf(path: string): number | null {
  if (!path.startsWith(`${routes.moves}/`)) return null;
  return libraryMoveParam({ id: path.slice(routes.moves.length + 1) });
}
