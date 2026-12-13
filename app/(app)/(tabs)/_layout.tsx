// The five places as tabs (the app standard's rule 5.4): the router's own tab navigator with the
// drawn TabBar (src/shell/AppTabs.tsx), no header of the system's. The list is src/places/tabs.ts;
// no place can be off yet, so every one is shown.
import { FOURTEEN_TABS } from '../../../src/places/tabs';
import { AppTabs } from '../../../src/shell/AppTabs';

export default function TabsLayout() {
  return <AppTabs tabs={FOURTEEN_TABS} />;
}
