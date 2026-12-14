// Check your email (C-03): the six-digit code (the phone offers it from Mail), Send a new code, Use
// a different email, and Continue. The frame draws six boxes; this is one field that takes the
// whole code, so the phone's one-time-code fill and VoiceOver read it as one.

import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { routes } from '../../navigation/routes';
import { FlowScreen } from '../../onboarding/FlowScreen';
import { useTokens } from '../../styles/theme';
import { Button, Text, TextField } from '../../ui';
import type { SignUpEvent, StepNote as Note } from '../sign-up-machine';
import { SIGN_UP_SCREEN_COPY } from '../strings';
import { StepNote } from './StepNote';

const LEAD_LEVEL = 1;
const CODE_LENGTH = 6;

export type CodeStepProps = {
  readonly email: string;
  readonly note?: Note;
  readonly busy: boolean;
  readonly send: (event: SignUpEvent) => void;
};

function SentTo({ email }: { readonly email: string }) {
  return (
    <Text level={LEAD_LEVEL} tone="muted">
      {`${SIGN_UP_SCREEN_COPY.codeSentTo} `}
      <Text level={LEAD_LEVEL} weight={600}>
        {email}
      </Text>
      {SIGN_UP_SCREEN_COPY.codeLife}
    </Text>
  );
}

export function CodeStep({ email, note, busy, send }: CodeStepProps) {
  const { spacing } = useTokens();
  const [code, setCode] = useState('');
  const verify = () => send({ type: 'verifyCode', code });
  return (
    <FlowScreen
      title={SIGN_UP_SCREEN_COPY.codeTitle}
      backFallback={routes.whoItsFor}
      footer={<Button label={SIGN_UP_SCREEN_COPY.verify} onPress={verify} busy={busy} fullWidth />}
    >
      <SentTo email={email} />
      <TextField
        label={SIGN_UP_SCREEN_COPY.codeLabel}
        value={code}
        onChangeText={setCode}
        onSubmitEditing={verify}
        disabled={busy}
        keyboardType="number-pad"
        autoComplete="one-time-code"
        textContentType="oneTimeCode"
        returnKeyType="done"
        maxLength={CODE_LENGTH}
        autoFocus
      />
      <View style={[styles.links, { gap: spacing.space2 }]}>
        <Button
          label={SIGN_UP_SCREEN_COPY.resend}
          onPress={() => send({ type: 'resendCode' })}
          variant="ghost"
          disabled={busy}
        />
        <Button
          label={SIGN_UP_SCREEN_COPY.differentEmail}
          onPress={() => send({ type: 'differentEmail' })}
          variant="ghost"
          disabled={busy}
        />
      </View>
      <StepNote note={note} />
    </FlowScreen>
  );
}

const styles = StyleSheet.create({
  links: { alignItems: 'flex-start' },
});
