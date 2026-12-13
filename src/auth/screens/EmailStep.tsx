// Your email (C-03): the address, then Send code. A new address makes an account; one Clerk has
// signs in (sign-up-machine.ts). No password, no social sign-in.

import { useState } from 'react';

import { routes } from '../../navigation/routes';
import { FlowScreen } from '../../onboarding/FlowScreen';
import { Button, TextField } from '../../ui';
import type { SignUpEvent, StepNote as Note } from '../sign-up-machine';
import { SIGN_UP_SCREEN_COPY } from '../strings';
import { StepNote } from './StepNote';

export type EmailStepProps = {
  readonly email: string;
  readonly note?: Note;
  readonly busy: boolean;
  /** The first screen showed the Terms and the privacy policy. */
  readonly legalAccepted: boolean;
  readonly send: (event: SignUpEvent) => void;
};

export function EmailStep({ email, note, busy, legalAccepted, send }: EmailStepProps) {
  const [typed, setTyped] = useState(email);
  const sendCode = () => send({ type: 'sendCode', email: typed, legalAccepted });
  return (
    <FlowScreen
      title={SIGN_UP_SCREEN_COPY.emailTitle}
      lead={SIGN_UP_SCREEN_COPY.emailLead}
      backFallback={routes.whoItsFor}
      footer={
        <Button label={SIGN_UP_SCREEN_COPY.sendCode} onPress={sendCode} busy={busy} fullWidth />
      }
    >
      <TextField
        label={SIGN_UP_SCREEN_COPY.emailLabel}
        placeholder={SIGN_UP_SCREEN_COPY.emailPlaceholder}
        value={typed}
        onChangeText={setTyped}
        onSubmitEditing={sendCode}
        disabled={busy}
        autoCapitalize="none"
        autoCorrect={false}
        autoComplete="email"
        textContentType="emailAddress"
        keyboardType="email-address"
        returnKeyType="send"
      />
      <StepNote note={note} />
    </FlowScreen>
  );
}
