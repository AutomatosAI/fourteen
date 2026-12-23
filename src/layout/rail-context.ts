// How much room the rail takes beside what is drawn inside the tabs (AppTabs.tsx gives it); 0 with
// no rail, and on every screen outside the tabs.

import { createContext, useContext } from 'react';

export const RailContext = createContext(0);

export function useRailRoom(): number {
  return useContext(RailContext);
}
