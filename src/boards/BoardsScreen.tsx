// Boards (C-12; US-110): Week or Season by Score, Sessions or Dry days, all from one GET /v1/boards.
// Each board in the server's order and ranks, the crown with its words, most improved on the Week
// board, and the person's own row pinned at the foot while it is off screen on a long board. Once
// the season has ended and its last week is final, the place is the season's end (C-20). People
// who do not share a board's figure sit under its ranked rows with "Not sharing" (US-117). After a
// failed refresh it keeps what the phone holds under the out-of-date line. While the person has
// stepped back (US-302), "You've stepped back" with "Come back" sits over the boards. While someone
// shares a percent, Weight joins the boards to choose from (US-303, weight-board.ts): the season's
// figure that counts, so it has no Week or Season of its own. Steps and Distance join the same way
// while someone shares them (activity-board.ts): never a score, never the crown. Over the rows sit
// the charts: the season race, this week split into its parts, and the group's target (RaceCard,
// SplitCard), drawn only from what the server sent: nobody who does not share, or stepped back. Beside
// the group's own boards is the League view (PRD-004 US-408, src/league/LeagueView.tsx), chosen at the
// top, or opened by a tap (its params: src/league/params.ts); a server before leagues offers neither.
// On a wide window (the iPad standard, T4) the table is the first column and the charts the second.

import { useEffect, useRef, useState, type ReactNode } from 'react';
import { FlatList, ScrollView, View, type ViewToken } from 'react-native';

import { TwoColumns } from '../layout/TwoColumns';
import { useWidthClass } from '../layout/use-layout';
import { PLACE_COPY } from '../places/strings';
import { TAB_SCREEN_EDGES } from '../shell/tabs';
import { useTokens } from '../styles/theme';
import { GroupSwitcher } from '../group/GroupSwitcher';
import { Header, OutOfDateNote, Screen, SegmentedControl, Text } from '../ui';
import { DayStates } from '../today/DayStates';
import { DAY_STATE_COPY } from '../today/strings';
import { WhoSees } from '../today/WhoSees';
import { SteppedBackCard } from '../sharing/SteppedBackCard';
import { useWhoSees } from '../sharing/use-who-sees';
import { useActivityGroup, useActivityShareSync } from '../activity-share/use-activity-share';
import { CountAskCard } from '../league/CountMeIn';
import { LeagueView } from '../league/LeagueView';
import type { BoardsView } from '../league/params';
import { LEAGUE_COPY } from '../league/strings';
import { useLeague } from '../league/use-league';
import { useBoards } from './use-boards';
import { boardLine, boardNote, notSharingRows, pinnedRow, type BoardRow } from './board-view';
import { BoardRowView, NotSharingRowView } from './BoardRowView';
import type { Boards, Period, Shown } from './schemas';
import { BoardCharts } from './BoardCharts';
import type { RaceMode } from './race';
import { SeasonEnd } from './SeasonEnd';
import { BOARDS_COPY } from './strings';
import { isShareBoard, shownChoices, shownOf, shownRows } from './weight-board';

const PERIODS = [
  { value: 'week', label: BOARDS_COPY.week },
  { value: 'season', label: BOARDS_COPY.season },
] as const;
const VIEWS = [
  { value: 'group', label: LEAGUE_COPY.group },
  { value: 'league', label: LEAGUE_COPY.league },
] as const;
type Choice = Readonly<{ period: Period; measure: Shown }>;

/** The line over the board and the note under it, for the board chosen. */
function headWords(
  boards: Boards,
  choice: Choice,
): Readonly<{ line: string; note: string | null }> {
  if (choice.measure === 'weight') {
    return { line: BOARDS_COPY.weightLine, note: BOARDS_COPY.weightNote };
  }
  if (choice.measure === 'steps' || choice.measure === 'distance') {
    const line = choice.measure === 'steps' ? BOARDS_COPY.stepsLine : BOARDS_COPY.distanceLine;
    return { line, note: BOARDS_COPY.activityNote };
  }
  const rows = shownRows(boards, choice.period, choice.measure);
  return {
    line: boardLine(boards, choice.period, choice.measure),
    note: boardNote(boards, rows, choice.measure),
  };
}

function BoardHead(props: {
  readonly boards: Boards;
  readonly choice: Choice;
  readonly onChoice: (choice: Choice) => void;
  readonly outOfDate: boolean;
  /** The charts, while there is no second column for them. */
  readonly charts: ReactNode;
}) {
  const { spacing } = useTokens();
  const label = useWhoSees();
  const { boards, choice, onChoice } = props;
  const { line, note } = headWords(boards, choice);
  return (
    <View style={{ gap: spacing.space3, paddingBottom: spacing.space2 }}>
      {props.outOfDate ? <OutOfDateNote words={BOARDS_COPY.outOfDate} /> : null}
      <SteppedBackCard />
      <CountAskCard />
      {props.charts}
      {isShareBoard(choice.measure) ? null : (
        <SegmentedControl
          options={PERIODS}
          value={choice.period}
          onChange={(period) => onChoice({ ...choice, period })}
          accessibilityLabel={BOARDS_COPY.period}
        />
      )}
      <SegmentedControl
        options={shownChoices(boards)}
        value={choice.measure}
        onChange={(measure) => onChoice({ ...choice, measure })}
        accessibilityLabel={BOARDS_COPY.measure}
      />
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: spacing.space3 }}>
        <Text variant="eyebrow" tone="muted">
          {line}
        </Text>
        <WhoSees seen={label('boards')} />
      </View>
      {note === null ? null : (
        <Text level={4} tone="muted">
          {note}
        </Text>
      )}
    </View>
  );
}

type BoardProps = Readonly<{ boards: Boards; outOfDate: boolean; charts: ReactNode }>;

function Board({ boards, outOfDate, charts }: BoardProps) {
  const { spacing } = useTokens();
  const [chosen, setChoice] = useState<Choice>({ period: 'week', measure: 'score' });
  const choice: Choice = { ...chosen, measure: shownOf(boards, chosen.measure) };
  const [onScreen, setOnScreen] = useState<ReadonlySet<string>>(new Set());
  const seen = useRef(({ viewableItems }: { viewableItems: ViewToken<BoardRow>[] }) =>
    setOnScreen(new Set(viewableItems.map((token) => token.item.memberId))),
  );
  const rows = shownRows(boards, choice.period, choice.measure);
  const unshared = isShareBoard(choice.measure)
    ? []
    : notSharingRows(boards, choice.period, choice.measure);
  const pinned = pinnedRow(rows, onScreen);
  return (
    <View style={{ flex: 1 }}>
      <FlatList
        data={rows}
        keyExtractor={(row) => row.memberId}
        renderItem={({ item }) => <BoardRowView row={item} />}
        onViewableItemsChanged={seen.current}
        ListHeaderComponent={
          <BoardHead
            boards={boards}
            choice={choice}
            onChoice={setChoice}
            outOfDate={outOfDate}
            charts={charts}
          />
        }
        ListFooterComponent={
          unshared.length === 0 ? null : (
            <View style={{ paddingTop: spacing.space2 }}>
              {unshared.map((row) => (
                <NotSharingRowView key={row.memberId} row={row} />
              ))}
            </View>
          )
        }
        contentContainerStyle={{ paddingHorizontal: spacing.space4, paddingBottom: spacing.space6 }}
      />
      {pinned === null ? null : (
        <View style={{ paddingHorizontal: spacing.space4 }}>
          <BoardRowView row={pinned} pinned />
        </View>
      )}
    </View>
  );
}

type TableViewProps = Readonly<{
  boards: Boards | undefined;
  head: ReactNode;
  /** What stands in the table's place while there are no boards. */
  waiting: ReactNode;
  outOfDate: boolean;
}>;

/** The group's table, with its charts over it or, when wide, in a column beside it. */
function TableView({ boards, head, waiting, outOfDate }: TableViewProps) {
  const { spacing } = useTokens();
  const wide = useWidthClass() === 'wide';
  const [raceMode, setRaceMode] = useState<RaceMode>('week');
  const charts =
    boards === undefined ? null : (
      <BoardCharts boards={boards} raceMode={raceMode} onRaceMode={setRaceMode} />
    );
  return (
    <Screen edges={TAB_SCREEN_EDGES} width={wide ? 'full' : 'reading'}>
      <TwoColumns
        narrow="first"
        first={
          <>
            {head}
            {boards === undefined ? (
              waiting
            ) : (
              <Board boards={boards} outOfDate={outOfDate} charts={wide ? null : charts} />
            )}
          </>
        }
        second={
          <ScrollView contentContainerStyle={{ gap: spacing.space3, padding: spacing.space4 }}>
            {charts}
          </ScrollView>
        }
      />
    </Screen>
  );
}

/** Which of the two views is on screen: the one picked, or the League once a tap opens it. */
function useBoardsView(leagueAt: string | null) {
  const league = useLeague();
  const [view, setView] = useState<BoardsView>('group');
  const { refetch } = league.query;
  const { offered } = league;
  useEffect(() => {
    if (leagueAt === null) return;
    setView('league');
  }, [leagueAt]);
  useEffect(() => {
    // a tap is about something new: the table is read again, once there is one to read
    if (leagueAt !== null && offered) void refetch();
  }, [leagueAt, offered, refetch]);
  return { league, view: offered ? view : 'group', setView } as const;
}

function ViewChoice(props: {
  readonly view: BoardsView;
  readonly onView: (view: BoardsView) => void;
}) {
  const { spacing } = useTokens();
  return (
    <View style={{ paddingHorizontal: spacing.space4, paddingBottom: spacing.space3 }}>
      <SegmentedControl
        options={VIEWS}
        value={props.view}
        onChange={props.onView}
        accessibilityLabel={LEAGUE_COPY.viewLabel}
      />
    </View>
  );
}

export function BoardsScreen({ leagueAt = null }: { readonly leagueAt?: string | null }) {
  const query = useBoards();
  const { league, view, setView } = useBoardsView(leagueAt);
  useActivityShareSync(useActivityGroup());
  const { spacing } = useTokens();
  const boards = query.data;
  const choice = league.offered ? <ViewChoice view={view} onView={setView} /> : null;
  if (view === 'league') {
    return (
      <Screen edges={TAB_SCREEN_EDGES}>
        <Header title={PLACE_COPY.boards.label} root />
        <GroupSwitcher />
        {choice}
        <LeagueView read={league} />
      </Screen>
    );
  }
  if (boards !== undefined && boards.end !== null) {
    return (
      <Screen edges={TAB_SCREEN_EDGES} scroll>
        <Header title={PLACE_COPY.boards.label} root />
        <GroupSwitcher />
        {choice}
        <View style={{ gap: spacing.space3, paddingHorizontal: spacing.space4 }}>
          {query.isRefetchError ? <OutOfDateNote words={BOARDS_COPY.outOfDate} /> : null}
          <CountAskCard />
          <SeasonEnd boards={boards} end={boards.end} />
        </View>
      </Screen>
    );
  }
  return (
    <TableView
      boards={boards}
      head={
        <>
          <Header title={PLACE_COPY.boards.label} root />
          <GroupSwitcher />
          {choice}
        </>
      }
      waiting={<DayStates query={query} loading={DAY_STATE_COPY.loadingBoards} />}
      outOfDate={query.isRefetchError}
    />
  );
}
