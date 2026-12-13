// Coaches's stack (the app standard's rule 5.4: a stack in each tab), starting at its root.
import { TAB_STACK_SETTINGS } from '../../../../src/shell/tabs';
import { TabStack } from '../../../../src/shell/TabStack';

export const unstable_settings = TAB_STACK_SETTINGS;

export default function CoachesLayout() {
  return <TabStack />;
}
