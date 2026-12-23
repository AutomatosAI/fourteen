// The charts of Boards: the season race, this week split into its parts and the group's target,
// drawn only from what the server sent. Narrower than wide they head the table, as on a phone; when
// wide they are the column beside it (the iPad standard, T4). Which way the race is counted is
// held by the screen, so it is the same after a turn.

import { RaceCard } from './RaceCard';
import type { RaceMode } from './race';
import type { Boards } from './schemas';
import { GroupTargetCard, SplitCard } from './SplitCard';

export type BoardChartsProps = Readonly<{
  boards: Boards;
  raceMode: RaceMode;
  onRaceMode: (mode: RaceMode) => void;
}>;

export function BoardCharts({ boards, raceMode, onRaceMode }: BoardChartsProps) {
  return (
    <>
      <RaceCard boards={boards} mode={raceMode} onMode={onRaceMode} />
      <SplitCard boards={boards} />
      <GroupTargetCard />
    </>
  );
}
