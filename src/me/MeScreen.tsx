// Me (C-15): who the person is in which group, their month (GET /v1/me/days, the calendar month of
// the server's today), the tiles with the server's numbers (tiles.ts), then Your targets and
// Settings. With weight "Only me", its tile (the person's own change since the season's start,
// worked out on the phone: src/weight) sits with the others, and the weight choice under them.
// For a person doing dry days, the drinks not had and money kept (src/drinks, only theirs); the
// challenges done this season with the server's tiles (PRD-002 US-206, US-208).
// Settings opens from the bar too, so nobody has to scroll to the last row to find it.
// Each figure says who sees it, by the person's switches (src/sharing/who-sees.ts, US-117). "What
// the group sees" opens from Settings; "What Auto knows about me" is a later story's screen. After
// a failed refresh the month stays under the out-of-date line. With several groups (PRD-003
// US-301) the month, the tiles and the line are the group on screen's. Under the month, Your
// training (TrainingCard): today, this week or this month, as rings, and the week as a picture to
// share (src/wrapped). Under the tiles, Your weeks
// and your bests (ProgressCards), only the person's; under the weight choice, the steps and
// distance shares for the group on screen (src/activity-share), off until the person turns one on.

import { useRouter } from 'expo-router';
import Settings from 'lucide-react-native/icons/settings';
import Target from 'lucide-react-native/icons/target';
import { StyleSheet, View } from 'react-native';

import { useBoards } from '../boards/use-boards';
import { DrinksTile } from '../drinks/DrinksTile';
import { useMoneySeen } from '../goal/use-money-seen';
import { HealthMoreCards } from '../health-more/HealthMoreCards';
import { routes } from '../navigation/routes';
import { useSharing } from '../sharing/use-sharing';
import { useWhoSees } from '../sharing/use-who-sees';
import { useMyGroups } from '../group/use-on-screen';
import { useMe } from '../onboarding/use-me';
import { PLACE_COPY } from '../places/strings';
import { TAB_SCREEN_EDGES } from '../shell/tabs';
import { useTokens } from '../styles/theme';
import { TARGETS_COPY } from '../targets/strings';
import { DayStates } from '../today/DayStates';
import { DAY_STATE_COPY } from '../today/strings';
import type { Today } from '../today/schemas';
import { useToday } from '../today/use-today';
import { WhoSees } from '../today/WhoSees';
import { Card, Header, ListRow, OutOfDateNote, Screen, Text } from '../ui';
import { WeightChoice } from '../weight-share/WeightChoice';
import { ActivityShareCard } from '../activity-share/ActivityShareCard';
import { WeightTile } from '../weight/WeightTile';
import { ShareYourWeek } from '../wrapped/WrappedOffer';
import { monthCells, monthOf } from './month';
import { MonthCard } from './MonthCard';
import { ProgressCards } from './ProgressCards';
import { ME_COPY } from './strings';
import { meTiles, type Tile } from './tiles';
import { TrainingCard } from './TrainingCard';
import { useMyDays } from './use-my-days';

function TileView({ tile }: { readonly tile: Tile }) {
  const { spacing } = useTokens();
  return (
    <Card style={styles.tile} padding="space4">
      <View style={{ gap: spacing.space1 }}>
        <Text variant="title" level={3}>
          {tile.value}
        </Text>
        <Text level={5} weight={600}>
          {tile.label}
        </Text>
        <WhoSees seen={tile.seen} />
      </View>
    </Card>
  );
}

function Month({ today }: { readonly today: string }) {
  const days = useMyDays(monthOf(today));
  const seen = useWhoSees();
  if (days.data === undefined) {
    return <DayStates query={days} loading={DAY_STATE_COPY.loadingMonth} />;
  }
  return (
    <>
      {days.isRefetchError ? <OutOfDateNote words={ME_COPY.outOfDate} /> : null}
      <MonthCard today={today} cells={monthCells(today, days.data)} seen={seen('days.session')} />
    </>
  );
}

function Rows() {
  const router = useRouter();
  const targets = useMe().data?.targets ?? null;
  return (
    <Card padding="space2">
      <ListRow
        title={TARGETS_COPY.row}
        summary={targets === null ? undefined : TARGETS_COPY.rowSummary(targets.sessionsAWeek)}
        icon={Target}
        onPress={() => router.push(routes.yourTargets)}
      />
      <ListRow
        title={ME_COPY.settings}
        summary={ME_COPY.settingsSummary}
        icon={Settings}
        onPress={() => router.push(routes.settings)}
      />
    </Card>
  );
}

/** The season's tiles, with weight and drinks not had, which stay on the phone. */
function Tiles({ today }: { readonly today: Today | undefined }) {
  const { spacing } = useTokens();
  const boards = useBoards();
  const sharing = useSharing().data;
  const moneySeen = useMoneySeen();
  return (
    <View style={[styles.tiles, { gap: spacing.space3 }]}>
      {meTiles(today, boards.data, sharing).map((tile) => (
        <TileView key={tile.key} tile={tile} />
      ))}
      {today === undefined ? null : <WeightTile seasonStartsOn={today.season.startsOn} />}
      {today?.dry.doing === true ? (
        <DrinksTile dryDays={today.dry.seasonDays} moneySeen={moneySeen} />
      ) : null}
    </View>
  );
}

export function MeScreen() {
  const { spacing } = useTokens();
  const router = useRouter();
  const me = useMe().data;
  const groupName = useMyGroups().onScreen?.name;
  const today = useToday();
  return (
    <Screen edges={TAB_SCREEN_EDGES} scroll>
      <Header
        title={PLACE_COPY.me.label}
        root
        actions={[
          {
            icon: Settings,
            accessibilityLabel: ME_COPY.settings,
            onPress: () => router.push(routes.settings),
          },
        ]}
      />
      <View style={{ gap: spacing.space3, paddingHorizontal: spacing.space4 }}>
        {me?.displayName && groupName !== undefined ? (
          <Text variant="eyebrow" tone="muted">
            {ME_COPY.who(me.displayName, groupName)}
          </Text>
        ) : null}
        {today.data === undefined ? (
          <DayStates query={today} loading={DAY_STATE_COPY.loadingMonth} />
        ) : (
          <>
            <Month today={today.data.date} />
            <TrainingCard today={today.data} />
            <ShareYourWeek today={today.data} readAt={today.dataUpdatedAt} />
          </>
        )}
        <Tiles today={today.data} />
        <ProgressCards doingDry={today.data?.dry.doing ?? true} />
        <WeightChoice />
        <ActivityShareCard />
        <HealthMoreCards season={today.data?.season ?? null} />
        <Rows />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  tiles: { flexDirection: 'row', flexWrap: 'wrap' },
  tile: { flexGrow: 1, flexBasis: '45%' },
});
