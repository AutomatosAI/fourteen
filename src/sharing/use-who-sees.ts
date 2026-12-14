// The label function (who-sees.ts) over the person's switches as the server holds them: what Today,
// Me and the boards call for each figure about the person.

import { useCallback } from 'react';

import type { Seen } from '../today/WhoSees';
import { useSharing } from './use-sharing';
import { whoSees, type Figure } from './who-sees';

export function useWhoSees(): (figure: Figure) => Seen {
  const sharing = useSharing().data;
  return useCallback((figure: Figure) => whoSees(figure, sharing), [sharing]);
}
