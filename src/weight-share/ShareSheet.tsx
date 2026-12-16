// The sheet before the percent is shared (US-303; PRD-003 section 8): the row as the group will
// see it this week (share.ts firstWeekCounts: the board starts from 0 and counts at most 1% a week),
// "Your group sees the percent. Nobody sees your weight, and we never hold it.", that nothing
// scores, then "Share as percent". A person without the health wording ("2027-03") is first shown
// only the lines they have not agreed to (HealthConsentStep); agreeing turns on only this switch,
// Not now changes nothing. A 403 health_consent_required from the server shows the same step.
// Nothing is offered while the season is not running or a weight is missing, and it says why.

import { useState } from 'react';
import { View } from 'react-native';

import { HealthConsentStep } from '../consent/HealthConsentStep';
import { useTokens } from '../styles/theme';
import { WhoSees } from '../today/WhoSees';
import { Button, Card, Sheet, Text } from '../ui';
import { percentFor, percentWords } from '../weight/percent';
import { useKept } from '../lib/use-kept';
import { weightEntry } from '../weight/use-weight';
import { blockerOf, firstWeekCounts } from './share';
import { WEIGHT_SHARE_COPY } from './strings';
import type { ChoiceActions, WeightGroup } from './use-weight-share';

const LINE_LEVEL = 4;

function Preview({ group }: { readonly group: WeightGroup }) {
  const { spacing } = useTokens();
  const state = useKept(weightEntry);
  const blocker = blockerOf(state, group.season);
  const percent = group.season === null ? null : percentFor(state, group.season.startsOn);
  if (blocker !== null || percent === null) {
    const words =
      blocker === 'season' ? WEIGHT_SHARE_COPY.needsSeason : WEIGHT_SHARE_COPY.needsWeights;
    return <Text level={LINE_LEVEL}>{words}</Text>;
  }
  const counts = percentWords(firstWeekCounts(percent));
  return (
    <Card>
      <View style={{ gap: spacing.space2 }}>
        <Text variant="eyebrow" tone="muted">
          {WEIGHT_SHARE_COPY.previewHead}
        </Text>
        <Text variant="title" level={4}>
          {WEIGHT_SHARE_COPY.previewRow(group.name ?? WEIGHT_SHARE_COPY.you, counts)}
        </Text>
        <Text level={5} tone="muted">
          {WEIGHT_SHARE_COPY.previewNote(percentWords(percent), counts)}
        </Text>
        <WhoSees seen="group" />
      </View>
    </Card>
  );
}

function Ask(props: {
  readonly group: WeightGroup;
  readonly onShare: () => void;
  readonly busy: boolean;
  readonly onClose: () => void;
}) {
  const state = useKept(weightEntry);
  const blocked = blockerOf(state, props.group.season) !== null;
  return (
    <>
      <Text variant="title" level={3} accessibilityRole="header">
        {WEIGHT_SHARE_COPY.sheetTitle}
      </Text>
      {props.group.groupName === null ? null : (
        <Text level={LINE_LEVEL}>{WEIGHT_SHARE_COPY.forGroup(props.group.groupName)}</Text>
      )}
      <Text level={LINE_LEVEL}>{WEIGHT_SHARE_COPY.sheetLead}</Text>
      <Preview group={props.group} />
      <Text level={LINE_LEVEL} tone="muted">
        {WEIGHT_SHARE_COPY.noCrown}
      </Text>
      <Button
        label={WEIGHT_SHARE_COPY.turnOn}
        onPress={props.onShare}
        busy={props.busy}
        disabled={blocked}
        fullWidth
      />
      <Button label={WEIGHT_SHARE_COPY.notNow} variant="ghost" onPress={props.onClose} fullWidth />
    </>
  );
}

export function ShareSheet({
  group,
  actions,
}: {
  readonly group: WeightGroup;
  readonly actions: ChoiceActions;
}) {
  const { spacing } = useTokens();
  const [consenting, setConsenting] = useState(false);
  const close = () => {
    setConsenting(false);
    actions.closeAsk();
  };
  const share = () => {
    if (group.needsConsent) return setConsenting(true);
    void actions.turnOn().then((outcome) => {
      if (outcome === 'consent') setConsenting(true);
      if (outcome === 'on') close();
    });
  };
  const agreed = () => {
    setConsenting(false);
    void actions.turnOn().then((outcome) => {
      if (outcome === 'on') close();
    });
  };
  return (
    <Sheet visible={actions.asking} onClose={close}>
      <View style={{ gap: spacing.space3, padding: spacing.space4 }}>
        {consenting ? (
          <HealthConsentStep agreed={group.agreed} onAgreed={agreed} onClose={close} />
        ) : (
          <Ask group={group} onShare={share} busy={actions.busy} onClose={close} />
        )}
      </View>
    </Sheet>
  );
}
