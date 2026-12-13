// One place's root screen while it is empty (Wave 0): the Header with the place's word (a tab's
// root, so no way back), then the EmptyState with the honest line. The tab bar keeps the bottom
// edge (TAB_SCREEN_EDGES). The route file for each place only mounts this with its name.

import type { ReactNode } from 'react';

import { TAB_SCREEN_EDGES } from '../shell/tabs';
import { EmptyState, Header, Screen } from '../ui';
import { PLACE_COPY } from './strings';
import { FOURTEEN_TABS, type PlaceName } from './tabs';

export type PlaceScreenProps = {
  readonly place: PlaceName;
  /** What follows the empty state (Me's Settings row). */
  readonly children?: ReactNode;
};

export function PlaceScreen({ place, children }: PlaceScreenProps) {
  const copy = PLACE_COPY[place];
  const icon = FOURTEEN_TABS.find((tab) => tab.route === place)?.icon;
  return (
    <Screen edges={TAB_SCREEN_EDGES} scroll>
      <Header title={copy.label} root />
      <EmptyState title={copy.empty} icon={icon} />
      {children}
    </Screen>
  );
}
