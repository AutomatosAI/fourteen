// Train together (routes.together, PRD-009 US-903): the group's room, over the tabs. The screen only
// wires; it is src/together/RoomScreen.tsx.
import { useLocalSearchParams } from 'expo-router';

import { roomParam } from '../../src/together/path';
import { RoomScreen } from '../../src/together/RoomScreen';

export default function Together() {
  return <RoomScreen group={roomParam(useLocalSearchParams())} />;
}
