// The short ask before the weight percent, the week's averages, or steps and distance shared with the
// group go on (PRD-003 section 8; "2027-04" for steps and distance, `version`): only
// the lines the person has not agreed to (wording.ts addedSince: the health lines, and the photo
// lines too for a person who agreed before photos), then Agree (POST /v1/consent "2027-03") or Not
// now. Agreeing reads the person again and then calls onAgreed, which turns on only the switch the
// person touched. Not now changes nothing. `words` is what it says round the lines: the sheets' own
// ("Agree and turn it on") unless named, as the card on Today, which turns nothing on, names its own.

import { useState } from 'react';
import { View } from 'react-native';

import { useApiClient } from '../app-state/session';
import { useHealthPort } from '../health/use-health';
import { useRefreshPerson } from '../onboarding/use-me';
import { useTokens } from '../styles/theme';
import { Button, Text, useAnnounce } from '../ui';
import { agree, agreeRefusal } from './consent';
import { CONSENT_VERSION, HEALTH_CONSENT_COPY, type AddedLinesCopy } from './strings';
import { addedSections, addedSince, forStore } from './wording';

const LINE_LEVEL = 4;

export type HealthConsentStepProps = Readonly<{
  /** The wording the person agreed to (GET /v1/me `consent.version`). */
  agreed: string | null;
  /** The wording to agree to: the health one ("2027-03") unless named (steps and distance: "2027-04"). */
  version?: string;
  /** What it says round the lines; the sheets' words unless named. */
  words?: AddedLinesCopy;
  onAgreed: () => void;
  onClose: () => void;
}>;

function Sections({
  agreed,
  version,
}: {
  readonly agreed: string | null;
  readonly version: string;
}) {
  const { spacing } = useTokens();
  const port = useHealthPort();
  return (
    <>
      {addedSections(forStore(addedSince(agreed, version), port.source)).map((section) => (
        <View key={section.heading} style={{ gap: spacing.space1 }}>
          <Text variant="eyebrow" tone="muted" accessibilityRole="header">
            {section.heading}
          </Text>
          {section.lines.map((line) => (
            <Text key={line} level={LINE_LEVEL}>
              {line}
            </Text>
          ))}
        </View>
      ))}
    </>
  );
}

export function HealthConsentStep({
  agreed,
  version = CONSENT_VERSION,
  words = HEALTH_CONSENT_COPY,
  onAgreed,
  onClose,
}: HealthConsentStepProps) {
  const client = useApiClient();
  const refresh = useRefreshPerson();
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  useAnnounce(problem);
  const onAgree = () => {
    setBusy(true);
    setProblem(null);
    agree(client, version)
      .then(refresh)
      .then(onAgreed)
      .catch((error: unknown) => setProblem(agreeRefusal(error).words))
      .finally(() => setBusy(false));
  };
  return (
    <>
      <Text variant="title" level={3} accessibilityRole="header">
        {words.title}
      </Text>
      <Text level={LINE_LEVEL} tone="muted">
        {words.intro}
      </Text>
      <Sections agreed={agreed} version={version} />
      {problem === null ? null : (
        <Text level={LINE_LEVEL} tone="danger" accessibilityLiveRegion="polite">
          {problem}
        </Text>
      )}
      <Button label={words.agree} onPress={onAgree} busy={busy} fullWidth />
      <Button label={words.notNow} variant="ghost" onPress={onClose} fullWidth />
    </>
  );
}
