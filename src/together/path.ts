// The room's page: /together?group={id}, and its one parameter read back. Pure.

import { routes } from '../navigation/routes';

export function roomPath(groupId: string): string {
  return `${routes.together}?group=${encodeURIComponent(groupId)}`;
}

export function roomParam(params: Readonly<Record<string, string | string[] | undefined>>) {
  const group = params['group'];
  return typeof group === 'string' && group.length > 0 && group.length <= 200 ? group : null;
}
