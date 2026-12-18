// Boards (routes.boards): the place's root, opened by hand, or at its League view by a tap (its
// params: src/league/params.ts). The screen only wires; it is src/boards/BoardsScreen.tsx.
import { useLocalSearchParams } from 'expo-router';

import { BoardsScreen } from '../../../../src/boards/BoardsScreen';
import { leagueOpenedAt } from '../../../../src/league/params';

export default function Boards() {
  return <BoardsScreen leagueAt={leagueOpenedAt(useLocalSearchParams())} />;
}
