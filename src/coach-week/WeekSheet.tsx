// The week, before and while it goes to the coaches (US-305): what Auto, Trainer, Physio and Sleep
// would get today, each figure by name (or that this phone does not read it), who runs them and on
// whose models, that it is averages only and never weight, that it is used for one reply and not
// kept while what a coach says back is kept and may mention a figure, and the switch. The same sheet
// opens from Settings and from a thread's "Sees your week". Turning it on without the health wording
// ("2027-03") first shows only the lines the person has not agreed to (HealthConsentStep); agreeing
// turns on this switch alone, Not now changes nothing.

import { useState } from 'react';
import { View } from 'react-native';

import { HealthConsentStep } from '../consent/HealthConsentStep';
import { needsHealthConsent } from '../consent/health';
import { useMe } from '../onboarding/use-me';
import { useTokens } from '../styles/theme';
import { Button, Card, Sheet, SwitchRow, Text } from '../ui';
import { COACH_WEEK_COPY } from './strings';
import { setCoachWeek, useCoachWeekOn, useWeekFigures } from './use-coach-week';
import { runByLine, weekLines } from './words';

const LINE_LEVEL = 4;

function Figures({ open }: { readonly open: boolean }) {
  const { spacing } = useTokens();
  const week = useWeekFigures(open);
  return (
    <Card>
      <View style={{ gap: spacing.space2 }}>
        <Text variant="eyebrow" tone="muted" accessibilityRole="header">
          {COACH_WEEK_COPY.todayHead}
        </Text>
        {week === undefined ? (
          <Text level={LINE_LEVEL}>{COACH_WEEK_COPY.reading}</Text>
        ) : (
          weekLines(week).map((line) => (
            <Text key={line} level={LINE_LEVEL}>
              {line}
            </Text>
          ))
        )}
        {week === null ? (
          <Text level={5} tone="muted">
            {COACH_WEEK_COPY.nothing}
          </Text>
        ) : null}
      </View>
    </Card>
  );
}

function About({
  open,
  onTurn,
}: {
  readonly open: boolean;
  readonly onTurn: (on: boolean) => void;
}) {
  const on = useCoachWeekOn();
  return (
    <>
      <Text variant="title" level={3} accessibilityRole="header">
        {COACH_WEEK_COPY.title}
      </Text>
      <Text level={LINE_LEVEL}>{COACH_WEEK_COPY.lead}</Text>
      <Text level={LINE_LEVEL}>{runByLine()}</Text>
      <Figures open={open} />
      <Text level={LINE_LEVEL} tone="muted">
        {COACH_WEEK_COPY.never}
      </Text>
      <Text level={LINE_LEVEL} tone="muted">
        {COACH_WEEK_COPY.kept}
      </Text>
      <SwitchRow title={COACH_WEEK_COPY.switchTitle} value={on} onChange={onTurn} />
    </>
  );
}

export type WeekSheetProps = Readonly<{
  visible: boolean;
  onClose: () => void;
  /** Open on the consent step (the server asked for the wording). */
  asking?: boolean;
}>;

export function WeekSheet({ visible, onClose, asking = false }: WeekSheetProps) {
  const { spacing } = useTokens();
  const me = useMe().data;
  const [consenting, setConsenting] = useState(false);
  const showConsent = consenting || asking;
  const close = () => {
    setConsenting(false);
    onClose();
  };
  const turn = (on: boolean) => {
    if (on && (me === undefined || needsHealthConsent(me.consent))) return setConsenting(true);
    setCoachWeek(on);
  };
  const agreed = () => {
    setConsenting(false);
    setCoachWeek(true);
    if (asking) onClose();
  };
  return (
    <Sheet visible={visible} onClose={close}>
      <View style={{ gap: spacing.space3, padding: spacing.space4 }}>
        {showConsent ? (
          <HealthConsentStep
            agreed={me?.consent.version ?? null}
            onAgreed={agreed}
            onClose={close}
          />
        ) : (
          <>
            <About open={visible} onTurn={turn} />
            <Button label={COACH_WEEK_COPY.done} variant="ghost" onPress={close} fullWidth />
          </>
        )}
      </View>
    </Sheet>
  );
}
