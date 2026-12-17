// Steps and distance with the group (the owner's 17 Dec ask): one switch a kind for the group on
// screen, off until the person turns it on. Turning one on opens the sheet first (ActivitySheet);
// turning it off stops it on the server, and says so if it could not (the switch stays on then).
// Mounted, the week's total for each kind that is on is kept up to date (use-activity-share.ts).
// Nothing is drawn by a server that offers no share, or on a phone without a store to read.

import { View } from 'react-native';

import { ACTIVITY_KINDS } from './api';
import { useHealthAvailability } from '../health/use-health';
import { useTokens } from '../styles/theme';
import { WhoSees } from '../today/WhoSees';
import { Card, SwitchRow, Text } from '../ui';
import { ActivitySheet } from './ActivitySheet';
import { ACTIVITY_KIND_COPY, ACTIVITY_SHARE_COPY } from './strings';
import { useActivityActions, useActivityGroup, useActivityShareSync } from './use-activity-share';

export function ActivityShareCard() {
  const { spacing } = useTokens();
  const group = useActivityGroup();
  useActivityShareSync(group);
  const actions = useActivityActions(group);
  const available = useHealthAvailability();
  if (!group.offered || group.on === null || available !== 'available') return null;
  const on = group.on;
  const shared = ACTIVITY_KINDS.some((kind) => on[kind]);
  return (
    <Card>
      <View style={{ gap: spacing.space2 }}>
        <Text variant="title" level={5}>
          {ACTIVITY_SHARE_COPY.title}
        </Text>
        {group.groupName === null ? null : (
          <Text level={4}>{ACTIVITY_SHARE_COPY.forGroup(group.groupName)}</Text>
        )}
        <Text level={4} tone="muted">
          {ACTIVITY_SHARE_COPY.intro}
        </Text>
        {ACTIVITY_KINDS.map((kind) => (
          <SwitchRow
            key={kind}
            title={ACTIVITY_KIND_COPY[kind].title}
            detail={ACTIVITY_KIND_COPY[kind].detail}
            value={on[kind]}
            disabled={actions.busy}
            onChange={(next) => (next ? actions.ask(kind) : actions.turnOff(kind))}
          />
        ))}
        <WhoSees seen={shared ? 'group' : 'you'} />
      </View>
      <ActivitySheet group={group} actions={actions} />
    </Card>
  );
}
