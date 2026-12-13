// The sign-up machine over fakes of Clerk's resources: a new address signs up, a known address signs
// in with a code on the same screens, every refusal in Clerk's words, finalize only once Clerk
// reads 'complete', and the store the screen holds (one event at a time, ignored events).

import type { useSignIn, useSignUp } from '@clerk/expo';
import { readFileSync } from 'node:fs';
import path from 'node:path';

import { describe, expect, it, vi } from 'vitest';

import { API_ERROR_COPY } from '../../api/strings';
import {
  COMPLETE_WAIT_MS,
  createSignUpMachine,
  IDENTIFIER_EXISTS,
  INITIAL_SIGN_UP,
  transition,
  type SignInCodePort,
  type SignUpPort,
  type SignUpState,
} from '../sign-up-machine';
import { SIGN_UP_NOTES } from '../strings';
import { CODE, EMAIL, fakePorts, knownAddress, refusal, run, SEND } from './fake-sign-up';

// Compile-time: @clerk/expo's signals resources ARE the ports, so the screen passes them straight
// in. npm run typecheck fails here if Clerk's shapes move.
type ClerkSignUp = ReturnType<typeof useSignUp>['signUp'];
type ClerkSignIn = ReturnType<typeof useSignIn>['signIn'];
const signUpFits = (signUp: ClerkSignUp): SignUpPort => signUp;
const signInFits = (signIn: ClerkSignIn): SignInCodePort => signIn;

describe('the sign-up machine: a new address', () => {
  it("Clerk's resources fit the ports as they are (no adapter)", () => {
    expect(typeof signUpFits).toBe('function');
    expect(typeof signInFits).toBe('function');
  });

  it('makes the account for the trimmed address, sends the code, verifies it, then finalizes', async () => {
    const ports = fakePorts();
    const { state, busy } = await run(ports, [SEND, CODE]);
    expect(state).toEqual({ step: 'complete' });
    expect(busy).toBe(false);
    expect(ports.signUp.create).toHaveBeenCalledWith({ emailAddress: EMAIL, legalAccepted: true });
    expect(ports.signUp.verifications.sendEmailCode).toHaveBeenCalledTimes(1);
    expect(ports.signUp.verifications.verifyEmailCode).toHaveBeenCalledWith({ code: '481902' });
    expect(ports.signUp.finalize).toHaveBeenCalledTimes(1);
    expect(ports.signIn.emailCode.sendCode).not.toHaveBeenCalled();
  });

  it('says nothing of the legal pages when the first screen did not show them', async () => {
    const ports = fakePorts();
    await run(ports, [{ ...SEND, legalAccepted: false }]);
    expect(ports.signUp.create).toHaveBeenCalledWith({ emailAddress: EMAIL });
  });

  it('shows the code step with the address, for a new account', async () => {
    const { state } = await run(fakePorts(), [SEND]);
    expect(state).toEqual({ step: 'code', email: EMAIL, flow: 'signUp' });
  });

  it('asks for an address that is not one, and calls nothing', async () => {
    const ports = fakePorts();
    for (const email of ['', '   ', 'ada', 'ada@example', 'a da@example.com']) {
      const { state } = await run(ports, [{ ...SEND, email }]);
      expect(state).toMatchObject({ step: 'email', note: { text: SIGN_UP_NOTES.needEmail } });
    }
    expect(ports.signUp.create).not.toHaveBeenCalled();
  });

  it("stays on the address with Clerk's words when Clerk refuses it", async () => {
    const ports = fakePorts();
    ports.signUp.create.mockResolvedValueOnce({
      error: refusal('form_param_format_invalid', 'Enter a valid email address.'),
    });
    const { state } = await run(ports, [SEND]);
    expect(state).toEqual({
      step: 'email',
      email: EMAIL,
      note: { tone: 'error', text: 'Enter a valid email address.' },
    });
  });

  it('stays on the address when the code cannot be sent', async () => {
    const ports = fakePorts();
    ports.signUp.verifications.sendEmailCode.mockRejectedValueOnce(new Error('offline'));
    const { state } = await run(ports, [SEND]);
    expect(state).toMatchObject({ step: 'email', note: { tone: 'error' } });
  });

  it("a wrong code stays on the code step in Clerk's words", async () => {
    const ports = fakePorts();
    ports.signUp.verifications.verifyEmailCode.mockResolvedValueOnce({
      error: refusal('form_code_incorrect', 'Incorrect code'),
    });
    const { state } = await run(ports, [SEND, CODE]);
    expect(state).toEqual({
      step: 'code',
      email: EMAIL,
      flow: 'signUp',
      note: { tone: 'error', text: 'Incorrect code' },
    });
    expect(ports.signUp.finalize).not.toHaveBeenCalled();
  });

  it('an empty code asks for it and calls nothing', async () => {
    const ports = fakePorts();
    const { state } = await run(ports, [SEND, { type: 'verifyCode', code: '  ' }]);
    expect(state).toMatchObject({ step: 'code', note: { text: SIGN_UP_NOTES.needCode } });
    expect(ports.signUp.verifications.verifyEmailCode).not.toHaveBeenCalled();
  });

  it('a sign-up Clerk leaves short of complete ends in words, never finalize', async () => {
    const ports = fakePorts('missing_requirements');
    const { state } = await run(ports, [SEND, CODE]);
    expect(state).toEqual({ step: 'error', email: EMAIL, message: SIGN_UP_NOTES.incomplete });
    expect(ports.signUp.finalize).not.toHaveBeenCalled();
  });

  it("a refused finalize ends in Clerk's words", async () => {
    const ports = fakePorts();
    ports.signUp.finalize.mockResolvedValueOnce({
      error: refusal('session_exists', 'You are already signed in.'),
    });
    const { state } = await run(ports, [SEND, CODE]);
    expect(state).toEqual({ step: 'error', email: EMAIL, message: 'You are already signed in.' });
  });

  it('sends a new code, and says so', async () => {
    const ports = fakePorts();
    const { state } = await run(ports, [SEND, { type: 'resendCode' }]);
    expect(state).toMatchObject({ note: { tone: 'info', text: SIGN_UP_NOTES.codeResent } });
    expect(ports.signUp.verifications.sendEmailCode).toHaveBeenCalledTimes(2);
  });

  it('a failed resend says why', async () => {
    const ports = fakePorts();
    await run(ports, [SEND]);
    ports.signUp.verifications.sendEmailCode.mockResolvedValueOnce({
      error: refusal('too_many_requests', 'Too many requests. Try again later.'),
    });
    const from: SignUpState = { step: 'code', email: EMAIL, flow: 'signUp' };
    const state = await transition(ports, from, { type: 'resendCode' });
    expect(state).toMatchObject({
      note: { tone: 'error', text: 'Too many requests. Try again later.' },
    });
  });
});

describe('the sign-up machine: the object Clerk hands out', () => {
  it('the fake hands out a new object once the attempt is created, as Clerk does', async () => {
    const ports = fakePorts();
    const before = ports.signUp;
    expect(ports.signUp).toBe(before);
    await run(ports, [SEND]);
    expect(ports.signUp).not.toBe(before);
    expect(before.status).toBe(ports.signUp.status);
  });

  it('reads the status from the object the hook holds after the verify, not one kept from before', async () => {
    let verified = false;
    const ok = async () => ({ error: null });
    const port = (status: string) => ({
      status,
      create: vi.fn(ok),
      verifications: {
        sendEmailCode: vi.fn(ok),
        verifyEmailCode: vi.fn(async () => {
          verified = true;
          return { error: null };
        }),
      },
      finalize: vi.fn(ok),
      reset: vi.fn(ok),
    });
    const kept = port('missing_requirements');
    const fresh = port('complete');
    const { signIn } = fakePorts();
    const machine = createSignUpMachine(() => ({ signUp: verified ? fresh : kept, signIn }));
    await machine.send(SEND);
    await machine.send(CODE);
    expect(machine.getSnapshot().state).toEqual({ step: 'complete' });
    expect(fresh.finalize).toHaveBeenCalledTimes(1);
    expect(kept.finalize).not.toHaveBeenCalled();
  });
});

describe('the sign-up machine: a session that never arrives', () => {
  it('leaves the complete step for Start again once the screen has waited long enough', async () => {
    const ports = fakePorts();
    const done = await run(ports, [SEND, CODE]);
    expect(done.state).toEqual({ step: 'complete' });
    const stuck = await transition(ports, done.state, { type: 'completeTimedOut' });
    expect(stuck).toEqual({ step: 'error', email: '', message: SIGN_UP_NOTES.completeTimedOut });
    expect(await transition(ports, stuck, { type: 'differentEmail' })).toEqual({
      step: 'email',
      email: '',
    });
  });

  it('ignores a late timer on any other step, and waits a generous, named time', async () => {
    const from: SignUpState = { step: 'code', email: EMAIL, flow: 'signUp' };
    expect(await transition(fakePorts(), from, { type: 'completeTimedOut' })).toBe(from);
    expect(COMPLETE_WAIT_MS).toBeGreaterThanOrEqual(20_000);
  });

  it('the screen starts the wait on the complete step and clears it when it leaves', () => {
    const screen = readFileSync(path.resolve(__dirname, '../screens/SignUpScreen.tsx'), 'utf8');
    expect(screen).toContain("useCompleteWait(state.step === 'complete', send);");
    expect(screen).toContain(
      "setTimeout(() => send({ type: 'completeTimedOut' }), COMPLETE_WAIT_MS)",
    );
    expect(screen).toContain('return () => clearTimeout(timer);');
  });
});

describe('the sign-up machine: an address that already has an account', () => {
  it('signs in with a code on the same screens', async () => {
    const ports = knownAddress(fakePorts());
    const sent = await run(ports, [SEND]);
    expect(sent.state).toEqual({ step: 'code', email: EMAIL, flow: 'signIn' });
    expect(ports.signIn.emailCode.sendCode).toHaveBeenCalledWith({ emailAddress: EMAIL });
    expect(ports.signUp.verifications.sendEmailCode).not.toHaveBeenCalled();
    const done = await transition(ports, sent.state, CODE);
    expect(done).toEqual({ step: 'complete' });
    expect(ports.signIn.emailCode.verifyCode).toHaveBeenCalledWith({ code: '481902' });
    expect(ports.signIn.finalize).toHaveBeenCalledTimes(1);
    expect(ports.signUp.finalize).not.toHaveBeenCalled();
  });

  it('uses the code the known-address check names', () => {
    expect(IDENTIFIER_EXISTS).toBe('form_identifier_exists');
  });

  it('a sign-in that asks for a second factor ends in words, never finalize', async () => {
    const ports = knownAddress(fakePorts('complete', 'needs_second_factor'));
    const { state } = await run(ports, [SEND, CODE]);
    expect(state).toEqual({ step: 'error', email: EMAIL, message: SIGN_UP_NOTES.unsupportedStep });
    expect(ports.signIn.finalize).not.toHaveBeenCalled();
  });

  it('a new code goes through the sign-in, with no address (the current attempt)', async () => {
    const ports = knownAddress(fakePorts());
    await run(ports, [SEND, { type: 'resendCode' }]);
    expect(ports.signIn.emailCode.sendCode).toHaveBeenLastCalledWith();
  });

  it('stays on the address when the sign-in code cannot be sent', async () => {
    const ports = knownAddress(fakePorts());
    ports.signIn.emailCode.sendCode.mockResolvedValueOnce({
      error: refusal('strategy_for_user_invalid', 'Email codes are off for this account.'),
    });
    const { state } = await run(ports, [SEND]);
    expect(state).toMatchObject({
      step: 'email',
      note: { text: 'Email codes are off for this account.' },
    });
  });
});

describe('the sign-up machine: the store the screen holds', () => {
  it('starts on the email step with nothing typed', () => {
    expect(createSignUpMachine(() => fakePorts()).getSnapshot()).toEqual({
      state: INITIAL_SIGN_UP,
      busy: false,
    });
  });

  it('Use a different email clears both attempts and keeps the address to change', async () => {
    const ports = fakePorts();
    const { state } = await run(ports, [SEND, { type: 'differentEmail' }]);
    expect(state).toEqual({ step: 'email', email: EMAIL });
    expect(ports.signUp.reset).toHaveBeenCalledTimes(1);
    expect(ports.signIn.reset).toHaveBeenCalledTimes(1);
  });

  it('Start again from the error step goes back to the address, even if a reset fails', async () => {
    const ports = fakePorts();
    ports.signUp.reset.mockRejectedValueOnce(new Error('no'));
    const from: SignUpState = { step: 'error', email: EMAIL, message: 'x' };
    expect(await transition(ports, from, { type: 'differentEmail' })).toEqual({
      step: 'email',
      email: EMAIL,
    });
  });

  it('an event the step does not take changes nothing and calls nothing', async () => {
    const ports = fakePorts();
    expect(await transition(ports, INITIAL_SIGN_UP, CODE)).toBe(INITIAL_SIGN_UP);
    expect(await transition(ports, INITIAL_SIGN_UP, { type: 'resendCode' })).toBe(INITIAL_SIGN_UP);
    const complete: SignUpState = { step: 'complete' };
    expect(await transition(ports, complete, SEND)).toBe(complete);
    const code: SignUpState = { step: 'code', email: EMAIL, flow: 'signUp' };
    expect(await transition(ports, code, SEND)).toBe(code);
    expect(ports.signUp.create).not.toHaveBeenCalled();
    expect(ports.signUp.finalize).not.toHaveBeenCalled();
  });

  it('drops a second event while one runs (a double tap sends once)', async () => {
    const ports = fakePorts();
    const machine = createSignUpMachine(() => ports);
    const first = machine.send(SEND);
    expect(machine.getSnapshot().busy).toBe(true);
    await machine.send(SEND);
    await first;
    expect(ports.signUp.create).toHaveBeenCalledTimes(1);
  });

  it('a failure outside Clerk ends in the error step and is never left busy', async () => {
    const machine = createSignUpMachine(() => {
      throw new Error('signUp is not ready');
    });
    await machine.send(SEND);
    expect(machine.getSnapshot()).toEqual({
      state: { step: 'error', email: '', message: API_ERROR_COPY.server },
      busy: false,
    });
  });

  it('tells each listener of every change, and stops when unsubscribed', async () => {
    const machine = createSignUpMachine(() => fakePorts());
    const listener = vi.fn();
    const stop = machine.subscribe(listener);
    await machine.send(SEND);
    expect(listener).toHaveBeenCalledTimes(2);
    stop();
    await machine.send({ type: 'resendCode' });
    expect(listener).toHaveBeenCalledTimes(2);
  });
});
