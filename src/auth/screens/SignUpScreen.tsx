// Sign up, or sign in (US-101; frames C-03): the email step, then the code step, over the step
// machine (sign-up-machine.ts) held with useSyncExternalStore, with Clerk's signals sign-up and
// sign-in passed straight in. Once Clerk's session is active the (auth) layout leaves for the app,
// where the onboarding gate takes over. Every word of a refusal comes from the machine.

import { useSignIn, useSignUp } from '@clerk/expo';
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';

import { legalPagesShown } from '../../navigation/links-out';
import { FlowScreen } from '../../onboarding/FlowScreen';
import { Button, LoadingState, Screen, Text } from '../../ui';
import {
  COMPLETE_WAIT_MS,
  createSignUpMachine,
  type AccountPorts,
  type SignUpEvent,
} from '../sign-up-machine';
import { SIGN_UP_SCREEN_COPY } from '../strings';
import { CodeStep } from './CodeStep';
import { EmailStep } from './EmailStep';

const MESSAGE_LEVEL = 2;

/** The machine over the latest Clerk resources (a ref, so one machine lives for the screen). */
function useSignUpMachine() {
  const { signUp } = useSignUp();
  const { signIn } = useSignIn();
  const latest = useRef<AccountPorts>({ signUp, signIn });
  useEffect(() => {
    latest.current = { signUp, signIn };
  }, [signUp, signIn]);
  const [machine] = useState(() => createSignUpMachine(() => latest.current));
  const snapshot = useSyncExternalStore(machine.subscribe, machine.getSnapshot);
  const send = useCallback((event: SignUpEvent) => void machine.send(event), [machine]);
  return { snapshot, send };
}

/** On the complete step, a way out if the signed-in session has not arrived in COMPLETE_WAIT_MS. */
function useCompleteWait(complete: boolean, send: (event: SignUpEvent) => void) {
  useEffect(() => {
    if (!complete) return undefined;
    const timer = setTimeout(() => send({ type: 'completeTimedOut' }), COMPLETE_WAIT_MS);
    return () => clearTimeout(timer);
  }, [complete, send]);
}

export function SignUpScreen() {
  const { snapshot, send } = useSignUpMachine();
  const { state, busy } = snapshot;
  useCompleteWait(state.step === 'complete', send);
  switch (state.step) {
    case 'email':
      return (
        <EmailStep
          email={state.email}
          note={state.note}
          busy={busy}
          legalAccepted={legalPagesShown()}
          send={send}
        />
      );
    case 'code':
      return <CodeStep email={state.email} note={state.note} busy={busy} send={send} />;
    case 'error':
      return (
        <FlowScreen
          title={SIGN_UP_SCREEN_COPY.errorTitle}
          footer={
            <Button
              label={SIGN_UP_SCREEN_COPY.startAgain}
              onPress={() => send({ type: 'differentEmail' })}
              busy={busy}
              fullWidth
            />
          }
        >
          <Text level={MESSAGE_LEVEL} accessibilityRole="alert">
            {state.message}
          </Text>
        </FlowScreen>
      );
    default:
      return (
        <Screen>
          <LoadingState label={SIGN_UP_SCREEN_COPY.completingLoading} />
        </Screen>
      );
  }
}
