// The short ask before a first photo (US-209): for a person who agreed to the wording before
// photos, only the lines photos add, under their headings (wording.ts addedSections), then Agree
// (POST /v1/consent "2027-02", which the server still takes: the health lines of "2027-03" are
// asked for on their own, before either health switch) or Not now. Agreeing reads the person again, so the gate and every
// screen see photos agreed.

import { useState } from 'react';
import { View } from 'react-native';

import { useApiClient } from '../app-state/session';
import { agree, agreeRefusal } from '../consent/consent';
import { PHOTO_LINES, PHOTOS_VERSION } from '../consent/strings';
import { addedSections } from '../consent/wording';
import { useRefreshPerson } from '../onboarding/use-me';
import { useTokens } from '../styles/theme';
import { Button, Text, useAnnounce } from '../ui';
import { PHOTO_CONSENT_COPY } from './strings';

const LINE_LEVEL = 4;

export type PhotoConsentStepProps = Readonly<{ onAgreed: () => void; onClose: () => void }>;

function Sections() {
  const { spacing } = useTokens();
  return (
    <>
      {addedSections(PHOTO_LINES).map((section) => (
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

export function PhotoConsentStep({ onAgreed, onClose }: PhotoConsentStepProps) {
  const client = useApiClient();
  const refresh = useRefreshPerson();
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  useAnnounce(problem);
  const onAgree = () => {
    setBusy(true);
    setProblem(null);
    agree(client, PHOTOS_VERSION)
      .then(refresh)
      .then(onAgreed)
      .catch((error: unknown) => setProblem(agreeRefusal(error).words))
      .finally(() => setBusy(false));
  };
  return (
    <>
      <Text variant="title" level={3} accessibilityRole="header">
        {PHOTO_CONSENT_COPY.title}
      </Text>
      <Text level={LINE_LEVEL} tone="muted">
        {PHOTO_CONSENT_COPY.intro}
      </Text>
      <Sections />
      {problem === null ? null : (
        <Text level={LINE_LEVEL} tone="danger" accessibilityLiveRegion="polite">
          {problem}
        </Text>
      )}
      <Button label={PHOTO_CONSENT_COPY.agree} onPress={onAgree} busy={busy} fullWidth />
      <Button label={PHOTO_CONSENT_COPY.notNow} variant="ghost" onPress={onClose} fullWidth />
    </>
  );
}
