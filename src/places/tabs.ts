// Fourteen's five places, in the order the bar draws them (the app standard's rule 5.4: three to
// five places of equal weight, src/shell/tabs.ts tabListFaults holds the list). Each is a folder of
// app/(app)/(tabs) by the same name, holding its own stack. Icons are lucide's, drawn at stroke 2
// (src/ui/paint.ts ICON_STROKE). No place can be off yet, so none names a feature.

import ClipboardList from 'lucide-react-native/icons/clipboard-list';
import MessageCircle from 'lucide-react-native/icons/message-circle';
import Sun from 'lucide-react-native/icons/sun';
import Trophy from 'lucide-react-native/icons/trophy';
import User from 'lucide-react-native/icons/user';
import type { LucideIcon } from 'lucide-react-native';

import type { ShellTab } from '../shell/tabs';
import { PLACE_COPY } from './strings';

export type PlaceName = keyof typeof PLACE_COPY;

export const FOURTEEN_TABS: readonly ShellTab<LucideIcon>[] = Object.freeze([
  { route: 'today', label: PLACE_COPY.today.label, icon: Sun },
  { route: 'group', label: PLACE_COPY.group.label, icon: MessageCircle },
  { route: 'boards', label: PLACE_COPY.boards.label, icon: Trophy },
  { route: 'coaches', label: PLACE_COPY.coaches.label, icon: ClipboardList },
  { route: 'me', label: PLACE_COPY.me.label, icon: User },
]);
