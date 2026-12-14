// The banter level (C-GS; docs/api.md, The banter level): how hard Auto goes in the round-up,
// "Gentle", "Banter" or "Merciless", changed by the owner only (PATCH /v1/groups/current with
// `{ banter }`), so only the owner sees it. The group as the server answers it goes in the cache;
// a refusal says why under the control and the control shows the level the server holds.

import { View } from 'react-native';

import { useTokens } from '../../styles/theme';
import { Card, SegmentedControl, Text, useAnnounce } from '../../ui';
import { refusalWords } from '../refusals';
import { BANTER_LEVELS, type Banter, type Group } from '../schemas';
import { GROUP_SETTINGS_COPY } from '../strings';
import { useChangeGroup } from '../use-group';

const LINE_LEVEL = 2;

const OPTIONS = BANTER_LEVELS.map((value) => ({
  value,
  label: GROUP_SETTINGS_COPY.banterLevels[value],
}));

export function BanterCard({ group }: { readonly group: Group }) {
  const { spacing } = useTokens();
  const change = useChangeGroup();
  const refusal = change.isError ? refusalWords(change.error) : null;
  useAnnounce(refusal, refusal !== null);
  if (group.role !== 'owner') return null;
  const shown: Banter = change.isPending ? (change.variables.banter ?? group.banter) : group.banter;
  return (
    <Card header={{ label: GROUP_SETTINGS_COPY.banter }}>
      <View style={{ gap: spacing.space3 }}>
        <SegmentedControl
          options={OPTIONS}
          value={shown}
          onChange={(banter) => change.mutate({ banter })}
          accessibilityLabel={GROUP_SETTINGS_COPY.banterLabel}
          disabled={change.isPending}
        />
        <Text level={LINE_LEVEL} tone="muted">
          {GROUP_SETTINGS_COPY.banterNote}
        </Text>
        {refusal === null ? null : (
          <Text level={LINE_LEVEL} tone="danger" accessibilityLiveRegion="polite">
            {refusal}
          </Text>
        )}
      </View>
    </Card>
  );
}
