// The five places as tabs (the app standard's rule 5.4): the router's own tab navigator with the
// drawn TabBar (src/shell/AppTabs.tsx), no header of the system's. The list is src/places/tabs.ts;
// no place can be off yet, so every one is shown. A tap on a push opens the Group place from here,
// whichever tab is showing (src/push/PushTaps.tsx), and a person's figure in the group's goal is kept
// in step from here (src/goal/GoalKeeper.tsx).
import { GoalKeeper } from '../../../src/goal/GoalKeeper';
import { FOURTEEN_TABS } from '../../../src/places/tabs';
import { PushTaps } from '../../../src/push/PushTaps';
import { AppTabs } from '../../../src/shell/AppTabs';

export default function TabsLayout() {
  return (
    <>
      <PushTaps />
      <GoalKeeper />
      <AppTabs tabs={FOURTEEN_TABS} />
    </>
  );
}
