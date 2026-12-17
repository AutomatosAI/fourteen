// The League view of Boards (PRD-004 US-408, US-409), for the group on screen: with no league, how
// to get into one (the owner starts one or joins with a code; a member reads that their owner can);
// with one, where it stands, who won once it has ended, Count me in, the code for the owner who runs
// it, the table, the weeks, and the owner's changes. What the phone holds stays under the
// out-of-date line after a failed refresh, without the code, which may have changed since.

import Trophy from 'lucide-react-native/icons/trophy';
import { useState } from 'react';
import { ScrollView, View } from 'react-native';

import { useMyGroups } from '../group/use-on-screen';
import { useTokens } from '../styles/theme';
import { DayStates } from '../today/DayStates';
import { Button, Card, EmptyState, OutOfDateNote, Text } from '../ui';
import { CountAskCard, CountSwitchCard } from './CountMeIn';
import { JoinLeagueSheet } from './JoinLeagueSheet';
import { LeagueCode } from './LeagueCode';
import { LeagueTable } from './LeagueTable';
import { LeagueWeeks } from './LeagueWeeks';
import { LeaveLeagueSheet } from './LeaveLeagueSheet';
import type { League } from './schemas';
import { StartLeagueSheet } from './StartLeagueSheet';
import { LEAGUE_COPY, LEAGUE_OWNER_COPY } from './strings';
import { TeamSheet } from './TeamSheet';
import { useCountAsk } from './use-count';
import type { LeagueRead } from './use-league';
import { stateLine, winnerLine } from './view';

type OwnerSheet = 'start' | 'join' | 'leave';
type OpenSheet = (sheet: OwnerSheet) => void;

/** The owner's two ways in: for a group in no league, and for one whose league is over. */
function WaysIn({ again, onOpen }: { readonly again: boolean; readonly onOpen: OpenSheet }) {
  return (
    <>
      <Button
        label={again ? LEAGUE_COPY.startAnother : LEAGUE_COPY.start}
        onPress={() => onOpen('start')}
        fullWidth
      />
      <Button label={LEAGUE_COPY.join} variant="outline" onPress={() => onOpen('join')} fullWidth />
    </>
  );
}

function NoLeague({ owner, onOpen }: { readonly owner: boolean; readonly onOpen: OpenSheet }) {
  const { spacing } = useTokens();
  return (
    <View style={{ gap: spacing.space3 }}>
      <EmptyState
        icon={Trophy}
        title={LEAGUE_COPY.noneTitle}
        message={owner ? LEAGUE_COPY.noneOwner : LEAGUE_COPY.noneMember}
      />
      {owner ? <WaysIn again={false} onOpen={onOpen} /> : null}
    </View>
  );
}

/** Its name, where it stands, and who won. */
function Heading({ league, owner }: { readonly league: League; readonly owner: boolean }) {
  const { spacing } = useTokens();
  const won = winnerLine(league);
  const alone = league.teams.length === 1 && league.state !== 'ended';
  return (
    <View style={{ gap: spacing.space1 }}>
      <Text variant="title" level={3} accessibilityRole="header">
        {league.name}
      </Text>
      <Text level={4} tone="muted">
        {stateLine(league)}
      </Text>
      {won === null ? null : (
        <Text level={3} weight={600}>
          {won}
        </Text>
      )}
      {alone ? (
        <Text level={4} tone="muted">
          {owner ? LEAGUE_COPY.alone : LEAGUE_COPY.aloneMember}
        </Text>
      ) : null}
    </View>
  );
}

/** The owner's changes: out of the league, and once it is over the way into another. */
function OwnerCard({ league, onOpen }: { readonly league: League; readonly onOpen: OpenSheet }) {
  const { spacing } = useTokens();
  const over = league.state === 'ended';
  return (
    <Card>
      <View style={{ gap: spacing.space3 }}>
        {over ? (
          <>
            <Text level={4} tone="muted">
              {LEAGUE_COPY.endedNote}
            </Text>
            <WaysIn again onOpen={onOpen} />
          </>
        ) : null}
        <Button
          label={LEAGUE_OWNER_COPY.leave}
          variant="ghost"
          onPress={() => onOpen('leave')}
          fullWidth
        />
      </View>
    </Card>
  );
}

function Playing(props: {
  readonly league: League;
  readonly owner: boolean;
  readonly fresh: boolean;
  readonly onOpen: OpenSheet;
}) {
  const { league, owner } = props;
  const { spacing } = useTokens();
  const asking = useCountAsk().league !== null;
  const [teamId, setTeamId] = useState<string | null>(null);
  const team = league.teams.find((each) => each.teamId === teamId && !each.you) ?? null;
  return (
    <View style={{ gap: spacing.space4 }}>
      <Heading league={league} owner={owner} />
      {asking ? <CountAskCard /> : null}
      {league.code !== null && props.fresh ? (
        <LeagueCode name={league.name} code={league.code} />
      ) : null}
      <LeagueTable league={league} onOpen={setTeamId} />
      <LeagueWeeks league={league} />
      {asking ? null : <CountSwitchCard />}
      {owner ? <OwnerCard league={league} onOpen={props.onOpen} /> : null}
      <TeamSheet team={team} runs={league.runs} onClose={() => setTeamId(null)} />
    </View>
  );
}

export function LeagueView({ read: { query, fresh } }: { readonly read: LeagueRead }) {
  const { spacing } = useTokens();
  const owner = useMyGroups().onScreen?.role === 'owner';
  const [sheet, setSheet] = useState<OwnerSheet | null>(null);
  const close = () => setSheet(null);
  const league = query.data;
  if (league === undefined) return <DayStates query={query} loading={LEAGUE_COPY.loading} />;
  return (
    <ScrollView
      contentContainerStyle={{ paddingHorizontal: spacing.space4, paddingBottom: spacing.space6 }}
    >
      <View style={{ gap: spacing.space3 }}>
        {query.isRefetchError ? <OutOfDateNote words={LEAGUE_COPY.outOfDate} /> : null}
        {league === null ? (
          <NoLeague owner={owner} onOpen={setSheet} />
        ) : (
          <Playing league={league} owner={owner} fresh={fresh} onOpen={setSheet} />
        )}
      </View>
      <StartLeagueSheet visible={sheet === 'start'} onClose={close} />
      <JoinLeagueSheet visible={sheet === 'join'} onClose={close} />
      <LeaveLeagueSheet visible={sheet === 'leave'} league={league?.name ?? ''} onClose={close} />
    </ScrollView>
  );
}
