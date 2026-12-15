// Today's season card (C-08): before the season, "The season starts {date}." and, for the owner
// while no season runs before it (also once an earlier warm-up has ended), "Start a warm-up now"
// with its confirm, which says the dates
// (PRD-002 US-201, src/group/WarmUpSheet.tsx); once it has ended, the season's done and a way to
// the final table. Nothing while it runs. The warm-up's dates are worked out from Today's own date
// (the group's clock) and the group as GET /v1/groups/current answers it.

import { useRouter } from 'expo-router';
import Sunrise from 'lucide-react-native/icons/sunrise';
import { useEffect, useState } from 'react';
import { View } from 'react-native';

import { seasonActionsOf } from '../group/season-actions';
import { SEASON_ACTIONS_COPY } from '../group/strings';
import { useGroup } from '../group/use-group';
import { WarmUpSheet } from '../group/WarmUpSheet';
import { isWholeMonth, longDate, monthName } from '../lib/calendar';
import { routes } from '../navigation/routes';
import { useTokens } from '../styles/theme';
import { Button, Card, Text } from '../ui';
import type { Today } from './schemas';
import { SEASON_TODAY_COPY } from './strings';

/** The owner's "Start a warm-up now", while the group's only season is still to come. */
function WarmUpButton({ today }: { readonly today: Today }) {
  const group = useGroup();
  const [open, setOpen] = useState(false);
  const warmUp = group.data === undefined ? null : seasonActionsOf(group.data, today.date).warmUp;
  const offered = warmUp !== null;
  // Once no warm-up is offered (it started), the sheet is closed for good, not left to reopen.
  useEffect(() => {
    if (!offered) setOpen(false);
  }, [offered]);
  if (warmUp === null) return null;
  return (
    <>
      <Button
        label={SEASON_ACTIONS_COPY.warmUp}
        icon={Sunrise}
        variant="outline"
        onPress={() => setOpen(true)}
      />
      <WarmUpSheet open={open} dates={warmUp} onClose={() => setOpen(false)} />
    </>
  );
}

function Before({ today }: { readonly today: Today }) {
  const { spacing } = useTokens();
  return (
    <Card>
      <View style={{ gap: spacing.space2 }}>
        <Text variant="title" level={4}>
          {SEASON_TODAY_COPY.before(longDate(today.season.startsOn))}
        </Text>
        <Text level={4} tone="muted">
          {SEASON_TODAY_COPY.beforeNote}
        </Text>
        <WarmUpButton today={today} />
      </View>
    </Card>
  );
}

function Ended({ today }: { readonly today: Today }) {
  const router = useRouter();
  const { spacing } = useTokens();
  const title = isWholeMonth(today.season)
    ? SEASON_TODAY_COPY.endedMonth(monthName(today.season.startsOn))
    : SEASON_TODAY_COPY.endedSeason;
  return (
    <Card>
      <View style={{ gap: spacing.space2 }}>
        <Text variant="title" level={4}>
          {title}
        </Text>
        <Text level={4} tone="muted">
          {SEASON_TODAY_COPY.endedNote}
        </Text>
        <Button
          label={SEASON_TODAY_COPY.seeBoards}
          variant="outline"
          onPress={() => router.navigate(routes.boards)}
        />
      </View>
    </Card>
  );
}

export function SeasonNote({ today }: { readonly today: Today }) {
  if (today.season.state === 'running') return null;
  return today.season.state === 'before' ? <Before today={today} /> : <Ended today={today} />;
}
