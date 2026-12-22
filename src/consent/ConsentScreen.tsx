// What goes where (US-102; frame C-04): section 6.12's table in plain words, the AI companies the
// coaches run on (wording.ts), and Agree and continue, which records the wording's version (POST
// /v1/consent). The gate shows this screen, and only this screen, until the person has agreed:
// GET /v1/me and this call are all the app sends before then. Not now signs out through the one
// clearing (nothing was sent but the address Clerk holds). An app whose wording is behind the
// server's says so and does not offer Agree; against a server still on an older wording this app
// knows, it shows and records that one (firstRunVersion). The logic is consent.ts.

import { useMutation } from '@tanstack/react-query';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { useSignOut } from '../app-state/use-sign-out';
import { useHealthPort } from '../health/use-health';
import { useOneAtATime } from '../lib/one-at-a-time';
import { OUTSIDE_PAGES } from '../navigation/links-out';
import { openPage } from '../navigation/open-page';
import { FlowScreen } from '../onboarding/FlowScreen';
import { useMe, useRefreshPerson } from '../onboarding/use-me';
import { useApiClient } from '../app-state/session';
import { useTokens } from '../styles/theme';
import { Button, Card, Text, useAnnounce } from '../ui';
import { agree, agreeRefusal, appIsBehind, firstRunVersion } from './consent';
import { CONSENT_COPY, CONSENT_NOTES } from './strings';
import { addedFor, ALL_ADDED, consentSections, forStore } from './wording';

const HEADING_LEVEL = 5;
const LINE_LEVEL = 2;
const NOTE_LEVEL = 3;

function Sections({ version }: { readonly version: string }) {
  const { spacing } = useTokens();
  const port = useHealthPort();
  const added = forStore(addedFor(version) ?? ALL_ADDED, port.source);
  return (
    <Card padding="space5">
      <View style={{ gap: spacing.space5 }}>
        {consentSections(undefined, added).map((section) => (
          <View key={section.heading} style={{ gap: spacing.space2 }}>
            <Text variant="title" level={HEADING_LEVEL} accessibilityRole="header">
              {section.heading}
            </Text>
            {section.lines.map((line) => (
              <Text key={line} level={LINE_LEVEL}>
                {line}
              </Text>
            ))}
          </View>
        ))}
      </View>
    </Card>
  );
}

/** "Full detail in the Privacy policy." — only when the build has the policy's address. */
function PolicyLine() {
  if (OUTSIDE_PAGES.privacy === null) return null;
  return (
    <Text level={NOTE_LEVEL} tone="muted">
      {`${CONSENT_COPY.detailBefore} `}
      <Text
        level={NOTE_LEVEL}
        accessibilityRole="link"
        onPress={() => openPage('privacy')}
        style={styles.link}
      >
        {CONSENT_COPY.privacyPolicy}
      </Text>
      {CONSENT_COPY.detailAfter}
    </Text>
  );
}

function Note({ words }: { readonly words: string | undefined }) {
  useAnnounce(words);
  if (!words) return null;
  return (
    <Text level={NOTE_LEVEL} tone="accent" accessibilityRole="alert">
      {words}
    </Text>
  );
}

function useAgree(version: string) {
  const client = useApiClient();
  const refresh = useRefreshPerson();
  const [note, setNote] = useState<string | undefined>();
  const [unfinished, setUnfinished] = useState(false);
  const once = useOneAtATime();
  const mutation = useMutation({
    mutationFn: () => agree(client, version),
    onMutate: () => setNote(undefined),
    onSuccess: () => refresh(),
    onError: (error) => {
      const refusal = agreeRefusal(error);
      setNote(refusal.words);
      setUnfinished(refusal.words === CONSENT_NOTES.notFinished);
      if (refusal.readAgain) void refresh();
    },
  });
  // after 502 automatos_unavailable the same call finishes it: the button says Try again
  const label = unfinished ? CONSENT_NOTES.tryAgain : CONSENT_COPY.agree;
  // one agree at a time, held before the button draws busy
  const agreeNow = () => once((done) => mutation.mutate(undefined, { onSettled: done }));
  return { note, label, agreeNow, busy: mutation.isPending };
}

export function ConsentScreen() {
  const me = useMe();
  const signOut = useSignOut();
  const version = firstRunVersion(me.data?.consent);
  const { note, label, agreeNow, busy } = useAgree(version);
  const behind = me.data !== undefined && appIsBehind(me.data.consent.current);
  const footer = (
    <>
      <Note words={behind ? CONSENT_NOTES.appBehind : note} />
      {behind ? null : <Button label={label} onPress={agreeNow} busy={busy} fullWidth />}
      <Button
        label={CONSENT_COPY.notNow}
        onPress={signOut.signOut}
        busy={signOut.busy}
        disabled={busy}
        variant="ghost"
        fullWidth
      />
    </>
  );
  return (
    <FlowScreen title={CONSENT_COPY.title} back={false} footer={footer}>
      <Sections version={version} />
      <PolicyLine />
    </FlowScreen>
  );
}

const styles = StyleSheet.create({
  link: { textDecorationLine: 'underline' },
});
