// Fakes of Clerk's signals sign-up and sign-in resources for the sign-up machine's tests: every call
// answers OK and moves `status` the way Clerk does, so nothing loads @clerk/expo or reaches Clerk.

import { vi } from 'vitest';

import {
  createSignUpMachine,
  type AccountPorts,
  type SignUpEvent,
  type SignUpState,
} from '../sign-up-machine';

type Result = { readonly error: unknown };
const OK: Result = Object.freeze({ error: null });

/** A ClerkAPIResponseError as the FAPI answers a refused step: the words are in errors[]. */
export function refusal(code: string, longMessage: string) {
  return Object.assign(new Error('api_response_error'), {
    clerkError: true,
    code: 'api_response_error',
    status: 422,
    errors: [{ code, message: 'is incorrect', longMessage }],
  });
}

// How these fakes behave is how @clerk/clerk-js 6.40 (the version @clerk/expo ~3.2 loads) behaves,
// read from node_modules/@clerk/clerk-js/dist/clerk.native.js and dist/types/core/resources/SignUp.d.ts:
// - useSignUp().signUp is the resource's `__internal_future` (SignUpFuture over one SignUp). Its
//   `status` is a getter over that SignUp. Every call answers only `{ error }`: no status.
// - A call posts through the SignUp's `_baseMutate`, which ends in `this.fromJSON(response)`: the
//   object the screen holds is updated in place, so its status is current after the await.
// - The answer also updates the Client. Client.fromJSON keeps the same SignUp (updating it) when the
//   ids match, and makes a NEW SignUp, with a new future, when they do not: so the first create (no
//   id yet) hands the hook a new object. SignIn is the same.
// So each fake keeps its data in one place that every object it hands out reads; the object the
// hook hands out is a new one once an attempt is created; and the calls are shared, so a test reads
// them through whichever object is current. The machine re-reads the ports after a verify, so it
// reads the status from the object the hook holds now (the "stale" test proves it would).

type SignUpData = { status: string; id: string | null };

/** Clerk's sign-up: a verified code moves it to afterCode; finalize refuses unless complete. */
export function fakeSignUp(afterCode = 'complete') {
  const data: SignUpData = { status: 'missing_requirements', id: null };
  const calls = {
    create: vi.fn(async (_params: { emailAddress: string; legalAccepted?: boolean }) => {
      data.id = 'sua_1';
      return OK;
    }),
    sendEmailCode: vi.fn(async (): Promise<Result> => OK),
    verifyEmailCode: vi.fn(async (_params: { code: string }): Promise<Result> => {
      data.status = afterCode;
      return OK;
    }),
    finalize: vi.fn(async (): Promise<Result> => {
      if (data.status !== 'complete') throw new Error('Cannot finalize a sign-up that is not done');
      return OK;
    }),
    reset: vi.fn(async (): Promise<Result> => OK),
  };
  const future = () => ({
    get status() {
      return data.status;
    },
    create: calls.create,
    verifications: { sendEmailCode: calls.sendEmailCode, verifyEmailCode: calls.verifyEmailCode },
    finalize: calls.finalize,
    reset: calls.reset,
  });
  return handedOut(data, future);
}

type SignInData = { status: string; id: string | null };

/** Clerk's sign-in, email code only: a verified code moves it to afterCode. */
export function fakeSignIn(afterCode = 'complete') {
  const data: SignInData = { status: 'needs_identifier', id: null };
  const calls = {
    sendCode: vi.fn(async (_params?: { emailAddress: string }): Promise<Result> => {
      data.id = 'sia_1';
      data.status = 'needs_first_factor';
      return OK;
    }),
    verifyCode: vi.fn(async (_params: { code: string }): Promise<Result> => {
      data.status = afterCode;
      return OK;
    }),
    finalize: vi.fn(async (): Promise<Result> => {
      if (data.status !== 'complete') throw new Error('Cannot finalize sign-in');
      return OK;
    }),
    reset: vi.fn(async (): Promise<Result> => OK),
  };
  const future = () => ({
    get status() {
      return data.status;
    },
    emailCode: { sendCode: calls.sendCode, verifyCode: calls.verifyCode },
    finalize: calls.finalize,
    reset: calls.reset,
  });
  return handedOut(data, future);
}

/** The object the hook hands out: the same one until the attempt's id changes, then a new one. */
function handedOut<T>(data: { id: string | null }, future: () => T): () => T {
  let held = future();
  let heldId = data.id;
  return () => {
    if (data.id !== heldId) {
      held = future();
      heldId = data.id;
    }
    return held;
  };
}

export type FakePorts = {
  readonly signUp: ReturnType<ReturnType<typeof fakeSignUp>>;
  readonly signIn: ReturnType<ReturnType<typeof fakeSignIn>>;
};

/** Both resources as the hooks hand them out now: each read answers the current object. */
export function fakePorts(afterSignUp = 'complete', afterSignIn = 'complete'): FakePorts {
  const signUp = fakeSignUp(afterSignUp);
  const signIn = fakeSignIn(afterSignIn);
  return {
    get signUp() {
      return signUp();
    },
    get signIn() {
      return signIn();
    },
  };
}

/** A sign-up that Clerk refuses because the address already has an account. */
export function knownAddress(ports: FakePorts): FakePorts {
  ports.signUp.create.mockImplementationOnce(async () => ({
    error: refusal('form_identifier_exists', 'That email address is taken.'),
  }));
  return ports;
}

/** Sends each event in turn; answers the last state and every state the screen was shown. */
export async function run(ports: AccountPorts, events: readonly SignUpEvent[]) {
  const machine = createSignUpMachine(() => ({ signUp: ports.signUp, signIn: ports.signIn }));
  const seen: SignUpState[] = [];
  machine.subscribe(() => seen.push(machine.getSnapshot().state));
  for (const event of events) await machine.send(event);
  return { state: machine.getSnapshot().state, seen, busy: machine.getSnapshot().busy };
}

export const EMAIL = 'ada@example.com';

export const SEND = {
  type: 'sendCode',
  email: `  ${EMAIL} `,
  legalAccepted: true,
} as const satisfies SignUpEvent;
export const CODE = { type: 'verifyCode', code: ' 481 902 ' } as const satisfies SignUpEvent;
