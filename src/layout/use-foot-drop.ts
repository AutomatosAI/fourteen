// How far this screen's bar at the foot reaches down (rail.ts footDrop), as a hook.

import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useKeyboardHeight } from '../ui/use-keyboard-height';
import { footDrop } from './rail';
import { useRailRoom } from './rail-context';

export function useFootDrop(): number {
  const railed = useRailRoom() > 0;
  const { bottom } = useSafeAreaInsets();
  return footDrop(railed, bottom, useKeyboardHeight());
}
