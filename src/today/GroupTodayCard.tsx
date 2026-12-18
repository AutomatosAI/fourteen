// The group on Today (C-08 The group; US-111): the season's two target bars with the forfeit line
// under them, the group's goal with its total (src/goal), and who has trained today, ticked or dashed, each with words; a friend who does not
// share check-ins (`trained` null) is neither, with "Not sharing". Who sees the bars and the
// person's own tick is the label's (src/sharing/use-who-sees.ts). A group of one (C-08
// new group) says the targets and the table start when a friend joins, with the code and the way
// to share it (the group's open invite, GET /v1/groups/current).

import Share2 from 'lucide-react-native/icons/share-2';
import Check from 'lucide-react-native/icons/check';
import { StyleSheet, View } from 'react-native';

import { GroupGoal } from '../goal/GoalBar';
import { useGroup } from '../group/use-group';
import { shareInvite } from '../group/share-invite';
import { INVITE_COPY, INVITE_NOTES } from '../group/strings';
import { initialOf } from '../lib/words';
import { useWhoSees } from '../sharing/use-who-sees';
import { useRoles, useTokens } from '../styles/theme';
import { avatarRole } from '../ui/avatar-fill';
import { ICON_STROKE } from '../ui/paint';
import { Button, Card, Text, useToast } from '../ui';
import type { Today, Trained } from './schemas';
import { GROUP_TODAY_COPY } from './strings';
import { TargetBar } from './TargetBar';
import { trainedCount, trainedMark, type TrainedMark } from './week-view';
import { WhoSees } from './WhoSees';

const DISC = 32;
const RING = 2;
const TICK = 16;
const TICK_ICON = 10;
const LINE_LEVEL = 5;

const LABELS: Readonly<Record<TrainedMark, (name: string) => string>> = Object.freeze({
  trained: GROUP_TODAY_COPY.trained,
  notYet: GROUP_TODAY_COPY.notYet,
  notSharing: GROUP_TODAY_COPY.notSharingLabel,
});

function Person({ person }: { readonly person: Trained }) {
  const { colours, spacing } = useTokens();
  const roles = useRoles();
  const name = person.you ? GROUP_TODAY_COPY.you : person.displayName;
  const mark = trainedMark(person);
  // not sharing: neither ticked nor dashed, the ring drawn in the card's own colour
  const ring =
    mark === 'trained'
      ? { borderColor: roles.session, borderStyle: 'solid' as const }
      : mark === 'notYet'
        ? { borderColor: colours.mutedForeground, borderStyle: 'dashed' as const }
        : { borderColor: colours.card, borderStyle: 'solid' as const };
  return (
    <View
      accessible
      accessibilityLabel={LABELS[mark](name)}
      style={[styles.person, { gap: spacing.space1 }]}
    >
      <View style={[styles.ring, ring]}>
        <View
          style={[
            styles.disc,
            { backgroundColor: roles[avatarRole(person.displayName, person.you)] },
          ]}
        >
          <Text level={LINE_LEVEL} weight={700}>
            {initialOf(person.displayName)}
          </Text>
        </View>
        {mark === 'trained' ? (
          <View
            style={[styles.tick, { backgroundColor: roles.session, borderColor: colours.card }]}
          >
            <Check size={TICK_ICON} color={colours.accentForeground} strokeWidth={ICON_STROKE} />
          </View>
        ) : null}
      </View>
      <Text level={LINE_LEVEL} weight={600} numberOfLines={1}>
        {name}
      </Text>
      {mark === 'notSharing' ? (
        <Text level={LINE_LEVEL} tone="muted" numberOfLines={1}>
          {GROUP_TODAY_COPY.notSharing}
        </Text>
      ) : null}
    </View>
  );
}

function TrainedToday({ today }: { readonly today: Today }) {
  const { spacing } = useTokens();
  const seen = useWhoSees();
  const people = today.group.trainedToday;
  return (
    <View style={{ gap: spacing.space3 }}>
      <View style={[styles.row, { gap: spacing.space1 }]}>
        <Text level={4}>{`${GROUP_TODAY_COPY.trainedToday} `}</Text>
        <Text level={4} weight={700}>
          {String(trainedCount(people))}
        </Text>
        <Text level={4} tone="muted">
          {GROUP_TODAY_COPY.ofPeople(today.group.people)}
        </Text>
      </View>
      <View style={[styles.row, styles.wrap]}>
        {people.map((person) => (
          <Person key={person.memberId} person={person} />
        ))}
      </View>
      <View style={[styles.row, { gap: spacing.space4 }]}>
        <Text level={LINE_LEVEL} tone="muted">
          {GROUP_TODAY_COPY.legendTrained}
        </Text>
        <Text level={LINE_LEVEL} tone="muted">
          {GROUP_TODAY_COPY.legendNotYet}
        </Text>
      </View>
      <WhoSees seen={seen('today.group.trainedToday.you')} what={GROUP_TODAY_COPY.yourTick} />
    </View>
  );
}

function JustYou() {
  const { spacing } = useTokens();
  const toast = useToast();
  const group = useGroup().data;
  const invite = group?.invite ?? null;
  const share = async () => {
    if (group === undefined || invite === null) return;
    if (!(await shareInvite(group.name, invite))) toast.show(INVITE_NOTES.shareFailed);
  };
  const code = invite === null ? '' : ` ${GROUP_TODAY_COPY.yourCode(invite.code)}`;
  return (
    <View style={{ gap: spacing.space2 }}>
      <Text level={3} weight={600}>
        {GROUP_TODAY_COPY.justYou}
      </Text>
      <Text level={4} tone="muted">
        {`${GROUP_TODAY_COPY.startsWithFriend}${code}`}
      </Text>
      {invite === null ? null : (
        <Button label={INVITE_COPY.share} icon={Share2} onPress={() => void share()} fullWidth />
      )}
    </View>
  );
}

export function GroupTodayCard({ today }: { readonly today: Today }) {
  const { spacing } = useTokens();
  const seen = useWhoSees();
  const alone = today.group.people === 1;
  const forfeit = today.group.forfeit;
  return (
    <Card>
      <View style={{ gap: spacing.space4 }}>
        <View style={[styles.row, styles.between, { gap: spacing.space3 }]}>
          <Text variant="title" level={4} accessibilityRole="header">
            {GROUP_TODAY_COPY.title}
          </Text>
          <WhoSees seen={seen('today.group.totals')} />
        </View>
        {alone ? null : (
          <>
            <TargetBar
              name={GROUP_TODAY_COPY.sessions}
              bar={today.group.sessions}
              counts="session"
            />
            <TargetBar name={GROUP_TODAY_COPY.dryDays} bar={today.group.dryDays} counts="dry" />
          </>
        )}
        {alone ? <JustYou /> : null}
        {forfeit === null ? null : (
          <Text level={4} tone="muted">
            {forfeit}
          </Text>
        )}
        <GroupGoal />
        {alone ? null : <TrainedToday today={today} />}
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center' },
  wrap: { flexWrap: 'wrap' },
  between: { justifyContent: 'space-between' },
  person: { flexBasis: '20%', alignItems: 'center' },
  ring: { borderWidth: RING, borderRadius: DISC, padding: RING },
  disc: {
    width: DISC,
    height: DISC,
    borderRadius: DISC / 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tick: {
    position: 'absolute',
    right: -RING,
    bottom: -RING,
    width: TICK,
    height: TICK,
    borderRadius: TICK / 2,
    borderWidth: RING,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
