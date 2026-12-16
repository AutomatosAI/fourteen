// The Weight row (C-07 Your targets, and Me): "Off", "Only me" or, while the server takes it,
// "Share as percent" for the group on screen (US-303). Kilos never leave the phone, and the row
// says so. Choosing Share opens the sheet first (ShareSheet.tsx); choosing Only me or Off while the
// percent is shared stops it on the server first, and says so if it could not (nothing changes
// then). While shared, the person sees both figures: their own change and what the board counts.
// Mounted here, the shared figure is kept up to date (use-weight-share.ts), in every group shared
// with. With several groups (PRD-003 US-301) the choice is the group on screen's, and says so.

import { View } from 'react-native';

import { useKept } from '../lib/use-kept';
import { useTokens } from '../styles/theme';
import { WhoSees } from '../today/WhoSees';
import { Card, SegmentedControl, Text } from '../ui';
import { percentFor } from '../weight/percent';
import { weightEntry } from '../weight/use-weight';
import type { WeightState } from '../weight/weight';
import { bothFigures, type Choice } from './share';
import { ShareSheet } from './ShareSheet';
import { WEIGHT_SHARE_COPY } from './strings';
import {
  useWeightChoice,
  useWeightGroup,
  useWeightShareSync,
  type WeightGroup,
} from './use-weight-share';

const TWO = Object.freeze([
  { value: 'off', label: WEIGHT_SHARE_COPY.off },
  { value: 'only_me', label: WEIGHT_SHARE_COPY.onlyMe },
] as const);
const THREE = Object.freeze([...TWO, { value: 'share', label: WEIGHT_SHARE_COPY.share }] as const);

/** The options: Share as percent only while the server takes it, or while the person shares. */
export function optionsFor(offered: boolean, choice: Choice) {
  return offered || choice === 'share' ? THREE : TWO;
}

/** The figure the board counts: the server's, else what this phone last heard. */
function countsOf(state: WeightState, group: WeightGroup): number | null {
  const kept = group.groupId === null ? null : (state.shares[group.groupId] ?? null);
  return group.server?.counts ?? kept?.counts ?? null;
}

function SharedLine({
  startsOn,
  counts,
}: {
  readonly startsOn: string;
  readonly counts: number | null;
}) {
  const state = useKept(weightEntry);
  const line = bothFigures(percentFor(state, startsOn), counts, startsOn);
  if (line === null) return null;
  return <Text level={4}>{line}</Text>;
}

export function WeightChoice() {
  const { spacing } = useTokens();
  const group = useWeightGroup();
  useWeightShareSync(group);
  const actions = useWeightChoice(group);
  const state = useKept(weightEntry);
  const shared = actions.choice === 'share';
  const counts = countsOf(state, group);
  return (
    <Card>
      <View style={{ gap: spacing.space2 }}>
        <Text variant="title" level={5}>
          {WEIGHT_SHARE_COPY.title}
        </Text>
        {group.groupName === null ? null : (
          <Text level={4}>{WEIGHT_SHARE_COPY.forGroup(group.groupName)}</Text>
        )}
        <Text level={4} tone="muted">
          {shared ? WEIGHT_SHARE_COPY.detailShared : WEIGHT_SHARE_COPY.detail}
        </Text>
        <SegmentedControl<Choice>
          options={optionsFor(group.offered, actions.choice)}
          value={actions.choice}
          onChange={actions.choose}
          disabled={actions.busy}
          accessibilityLabel={WEIGHT_SHARE_COPY.choiceLabel}
        />
        {shared && group.season !== null ? (
          <SharedLine startsOn={group.season.startsOn} counts={counts} />
        ) : null}
        <WhoSees seen={shared ? 'group' : 'you'} />
      </View>
      <ShareSheet group={group} actions={actions} />
    </Card>
  );
}
