// The room's page: /together?group={id}, with &room={id} for the one Today named, and its parameters
// read back. Pure.

import { routes } from '../navigation/routes';

export function roomPath(groupId: string, roomId: string | null = null): string {
  const page = `${routes.together}?group=${encodeURIComponent(groupId)}`;
  return roomId === null ? page : `${page}&room=${encodeURIComponent(roomId)}`;
}

type Params = Readonly<Record<string, string | string[] | undefined>>;

const idOf = (value: string | string[] | undefined): string | null =>
  typeof value === 'string' && value.length > 0 && value.length <= 200 ? value : null;

export function roomParams(
  params: Params,
): Readonly<{ group: string | null; asked: string | null }> {
  return { group: idOf(params['group']), asked: idOf(params['room']) };
}
