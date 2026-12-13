// The sign-up step machine (US-101; frames C-03 Your email and C-03 Check your email): email →
// code → complete | error. One way in, an email and a six-digit code, so a person never has to
// know whether they have an account: a new address signs up on Fourteen's own Clerk application,
// and an address Clerk already has (form_identifier_exists) signs in with an email code instead,
// on the same two screens. Pure TypeScript over two ports, the slices of @clerk/expo's signals
// resources (useSignUp().signUp, useSignIn().signIn) the steps use; both fit as they are, so the
// screen passes them straight in. Every Clerk refusal lands on the step in Clerk's own words
// (server-words.ts); the machine itself never throws.
//
// finalize() runs only once Clerk reads 'complete'. A sign-up that stops at missing_requirements
// (the application asks for something this app does not collect) and a sign-in that asks for a
// second factor (no screen for one here) end in the error step with words that say so.

import { logger } from '../lib/logger';
import { clerkCode, serverWords } from './server-words';
import { SIGN_UP_NOTES } from './strings';

type ClerkResult = Promise<{ readonly error: unknown }>;
type CodeParams = { readonly code: string };

/** The slice of Clerk's signals sign-up (SignUpFutureResource) the steps use. */
export interface SignUpPort {
  readonly status: string;
  create(params: { emailAddress: string; legalAccepted?: boolean }): ClerkResult;
  readonly verifications: {
    sendEmailCode(): ClerkResult;
    verifyEmailCode(params: CodeParams): ClerkResult;
  };
  finalize(): ClerkResult;
  reset(): ClerkResult;
}

/** The slice of Clerk's signals sign-in (SignInFutureResource) an email code needs. */
export interface SignInCodePort {
  readonly status: string;
  readonly emailCode: {
    sendCode(params?: { emailAddress: string }): ClerkResult;
    verifyCode(params: CodeParams): ClerkResult;
  };
  finalize(): ClerkResult;
  reset(): ClerkResult;
}

export type AccountPorts = { readonly signUp: SignUpPort; readonly signIn: SignInCodePort };

/** Which resource the code belongs to: a new account, or one Clerk already had. */
export type Flow = 'signUp' | 'signIn';

export type StepNote = { readonly tone: 'error' | 'info'; readonly text: string };

export type SignUpState =
  | { readonly step: 'email'; readonly email: string; readonly note?: StepNote }
  | {
      readonly step: 'code';
      readonly email: string;
      readonly flow: Flow;
      readonly note?: StepNote;
    }
  | { readonly step: 'complete' }
  /** Nothing more this attempt can do: the screen offers Start again. */
  | { readonly step: 'error'; readonly email: string; readonly message: string };

export type SignUpEvent =
  /** legalAccepted: the first screen showed the Terms and the privacy policy, agreed by going on. */
  | { readonly type: 'sendCode'; readonly email: string; readonly legalAccepted: boolean }
  | { readonly type: 'verifyCode'; readonly code: string }
  | { readonly type: 'resendCode' }
  | { readonly type: 'differentEmail' }
  /** The screen waited COMPLETE_WAIT_MS on the complete step and the session never arrived. */
  | { readonly type: 'completeTimedOut' };

export const INITIAL_SIGN_UP: SignUpState = Object.freeze({ step: 'email', email: '' });

/**
 * How long the complete step waits for Clerk's signed-in session to reach the phone before it gives
 * the person a way out: generous, because a slow network can hold Clerk's session for a while.
 */
export const COMPLETE_WAIT_MS = 30_000;

/** Clerk's code for a sign-up whose address already has an account. */
export const IDENTIFIER_EXISTS = 'form_identifier_exists';

/** Enough of an address to send to Clerk; Clerk itself judges the rest. */
const EMAIL_SHAPE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const SECOND_FACTOR_STATUSES: ReadonlySet<string> = new Set([
  'needs_second_factor',
  'needs_client_trust',
]);

type Attempt = { readonly ok: true } | { readonly ok: false; readonly error: unknown };

async function attempt(call: () => ClerkResult): Promise<Attempt> {
  try {
    const { error } = await call();
    return error === null || error === undefined ? { ok: true } : { ok: false, error };
  } catch (error) {
    return { ok: false, error };
  }
}

/** The step's words for a refusal; the log gets Clerk's code only, never the address or a code. */
function refusal(error: unknown): StepNote {
  logger.warn('[auth] a sign-up step was refused', clerkCode(error) ?? 'no code');
  return { tone: 'error', text: serverWords(error) };
}

function errorNote(text: string): StepNote {
  return { tone: 'error', text };
}

/** A sign-up for a new address; for one Clerk has, a sign-in code to the same address. */
async function sendCode(
  ports: AccountPorts,
  typed: string,
  legalAccepted: boolean,
): Promise<SignUpState> {
  const email = typed.trim();
  if (!EMAIL_SHAPE.test(email)) {
    return { step: 'email', email, note: errorNote(SIGN_UP_NOTES.needEmail) };
  }
  const created = await attempt(() =>
    ports.signUp.create(
      legalAccepted ? { emailAddress: email, legalAccepted } : { emailAddress: email },
    ),
  );
  if (!created.ok && clerkCode(created.error) === IDENTIFIER_EXISTS) {
    const sent = await attempt(() => ports.signIn.emailCode.sendCode({ emailAddress: email }));
    return sent.ok
      ? { step: 'code', email, flow: 'signIn' }
      : { step: 'email', email, note: refusal(sent.error) };
  }
  if (!created.ok) return { step: 'email', email, note: refusal(created.error) };
  const sent = await attempt(() => ports.signUp.verifications.sendEmailCode());
  return sent.ok
    ? { step: 'code', email, flow: 'signUp' }
    : { step: 'email', email, note: refusal(sent.error) };
}

type CodeState = Extract<SignUpState, { step: 'code' }>;

/** Finalize once Clerk reads complete; anything else is a step this app cannot take. */
async function finish(
  resource: SignUpPort | SignInCodePort,
  state: CodeState,
): Promise<SignUpState> {
  const { status } = resource;
  if (status === 'complete') {
    const finalized = await attempt(() => resource.finalize());
    if (finalized.ok) return { step: 'complete' };
    return { step: 'error', email: state.email, message: refusal(finalized.error).text };
  }
  logger.warn('[auth] sign-up stopped at a step this app does not handle', status);
  const words = SECOND_FACTOR_STATUSES.has(status)
    ? SIGN_UP_NOTES.unsupportedStep
    : SIGN_UP_NOTES.incomplete;
  return { step: 'error', email: state.email, message: words };
}

/**
 * Clerk's verify answers only `{ error }`, never the status. @clerk/clerk-js 6.40 updates the object
 * it was called on in place (`_baseMutate` ends in `this.fromJSON(response)`), but the hook may hand
 * out a new object for the same attempt (Client.fromJSON makes a new SignUp when the ids differ), so
 * the status is read from the ports as they are after the await (`reread`), never from an object
 * kept from before it.
 */
async function verifyCode(
  ports: AccountPorts,
  state: CodeState,
  typed: string,
  reread: () => AccountPorts,
): Promise<SignUpState> {
  const code = typed.replace(/\s/g, '');
  if (!code) return { ...state, note: errorNote(SIGN_UP_NOTES.needCode) };
  const verified = await attempt(() =>
    state.flow === 'signUp'
      ? ports.signUp.verifications.verifyEmailCode({ code })
      : ports.signIn.emailCode.verifyCode({ code }),
  );
  if (!verified.ok) return { ...state, note: refusal(verified.error) };
  const now = reread();
  return finish(state.flow === 'signUp' ? now.signUp : now.signIn, state);
}

async function resendCode(ports: AccountPorts, state: CodeState): Promise<SignUpState> {
  const sent = await attempt(() =>
    state.flow === 'signUp'
      ? ports.signUp.verifications.sendEmailCode()
      : ports.signIn.emailCode.sendCode(),
  );
  const note: StepNote = sent.ok
    ? { tone: 'info', text: SIGN_UP_NOTES.codeResent }
    : refusal(sent.error);
  return { ...state, note };
}

function emailOf(state: SignUpState): string {
  return state.step === 'complete' ? '' : state.email;
}

/** Clears both of Clerk's attempts (local state, no request) and goes back to the address. */
async function differentEmail(ports: AccountPorts, state: SignUpState): Promise<SignUpState> {
  const cleared = await Promise.all([
    attempt(() => ports.signUp.reset()),
    attempt(() => ports.signIn.reset()),
  ]);
  if (cleared.some((each) => !each.ok)) logger.warn('[auth] Clerk could not clear an attempt');
  return { step: 'email', email: emailOf(state) };
}

/**
 * One event against one state. An event the state does not take (a code on the email step,
 * anything once complete) changes nothing and calls nothing.
 */
export async function transition(
  ports: AccountPorts,
  state: SignUpState,
  event: SignUpEvent,
  reread: () => AccountPorts = () => ports,
): Promise<SignUpState> {
  if (event.type === 'differentEmail') return differentEmail(ports, state);
  if (event.type === 'completeTimedOut') {
    return state.step === 'complete'
      ? { step: 'error', email: '', message: SIGN_UP_NOTES.completeTimedOut }
      : state;
  }
  if (state.step === 'email') {
    return event.type === 'sendCode' ? sendCode(ports, event.email, event.legalAccepted) : state;
  }
  if (state.step !== 'code') return state;
  if (event.type === 'verifyCode') return verifyCode(ports, state, event.code, reread);
  return event.type === 'resendCode' ? resendCode(ports, state) : state;
}

/** transition() catches every Clerk failure; this catches the rest, so busy always clears. */
async function settle(
  getPorts: () => AccountPorts,
  from: SignUpState,
  event: SignUpEvent,
): Promise<SignUpState> {
  try {
    return await transition(getPorts(), from, event, getPorts);
  } catch (error) {
    logger.error('[auth] a sign-up step failed outside Clerk', error);
    return { step: 'error', email: emailOf(from), message: serverWords(error) };
  }
}

export type SignUpSnapshot = { readonly state: SignUpState; readonly busy: boolean };

export type SignUpMachine = {
  /** A new object on every change (useSyncExternalStore's contract). */
  readonly getSnapshot: () => SignUpSnapshot;
  readonly subscribe: (listener: () => void) => () => void;
  /** Runs one event; while one runs, another is dropped (a double tap never sends twice). */
  readonly send: (event: SignUpEvent) => Promise<void>;
};

/**
 * The step machine the screen holds. getPorts answers the latest Clerk resources; each event makes
 * its calls on the ports it read first, and reads the status again from getPorts after a verify.
 */
export function createSignUpMachine(getPorts: () => AccountPorts): SignUpMachine {
  let snapshot: SignUpSnapshot = Object.freeze({ state: INITIAL_SIGN_UP, busy: false });
  let listeners: readonly (() => void)[] = [];
  const publish = (state: SignUpState, busy: boolean) => {
    snapshot = Object.freeze({ state, busy });
    for (const listener of listeners) listener();
  };
  return Object.freeze({
    getSnapshot: () => snapshot,
    subscribe: (listener: () => void) => {
      listeners = [...listeners, listener];
      return () => {
        listeners = listeners.filter((listed) => listed !== listener);
      };
    },
    send: async (event: SignUpEvent) => {
      if (snapshot.busy) return;
      const from = snapshot.state;
      publish(from, true);
      publish(await settle(getPorts, from, event), false);
    },
  });
}
