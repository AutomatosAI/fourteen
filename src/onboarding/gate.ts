// The onboarding gate's decision (US-102, US-104; the brief's order): signed in → consent → the
// name → start or join → your targets → the five places. Pure over GET /v1/me (me.ts), the path the person is on
// and an invite kept from a link (src/navigation/pending-invite.ts). gateView is the whole decision
// and OnboardingGate.tsx only draws it: it renders the screens for a path the step allows, and otherwise sends the person where the
// step says, so a screen the step does not allow is never mounted and never sends anything. Before
// the person agrees, the consent screen is the only one: with GET /v1/me it sends POST /v1/consent
// and nothing else (docs/api.md: every other route answers 403 consent_required until then).

import { routes } from '../navigation/routes';
import type { Me } from './me';

export type Step = 'consent' | 'name' | 'group' | 'targets' | 'ready';

export function stepOf(me: Me): Step {
  if (!me.consent.agreed) return 'consent';
  if (me.displayName === null) return 'name';
  if (me.group === null) return 'group';
  return me.targets === null ? 'targets' : 'ready';
}

export type GateMove = Readonly<{ kind: 'stay' }> | Readonly<{ kind: 'go'; href: string }>;

const STAY: GateMove = Object.freeze({ kind: 'stay' });
const go = (href: string): GateMove => Object.freeze({ kind: 'go', href });

/** Where a person in none may be: choosing, starting (all three steps) and joining. */
const GROUP_PATHS: readonly string[] = [routes.startOrJoin, routes.startGroup, routes.join];

/**
 * Where a person with a group and no targets may be: the targets step; Start a group, whose last
 * step (the invite) shows once the group exists; and Join, which takes an invite kept from a link
 * (so the kept invite and this step never send the person back and forth).
 */
const TARGETS_PATHS: readonly string[] = [routes.yourTargets, routes.startGroup, routes.join];

/**
 * Steps a person who is set up has left behind. Your targets stays open: Me reaches it later. Start a group stays open: its last step, the
 * invite, shows once the group exists. Join stays open for an invite opened later.
 */
const DONE_PATHS: readonly string[] = [routes.consent, routes.yourName, routes.startOrJoin];

export type GateInput = Readonly<{
  step: Step;
  /** The path as the router names it (usePathname): no group segments. */
  path: string;
  /** A code kept from an invite link, not yet offered. */
  pendingInvite: string | null;
}>;

/** Where a person who can join goes when a kept invite is waiting: Join, which takes it. */
function offerInvite({ path, pendingInvite }: GateInput): GateMove | null {
  return pendingInvite !== null && path !== routes.join ? go(routes.join) : null;
}

/** The paths each step allows once a person can join, and where any other path sends them. */
const STEP_PATHS: Readonly<
  Record<'group' | 'targets', { paths: readonly string[]; home: string }>
> = Object.freeze({
  group: { paths: GROUP_PATHS, home: routes.startOrJoin },
  targets: { paths: TARGETS_PATHS, home: routes.yourTargets },
});

export function gateMove(input: GateInput): GateMove {
  const { step, path } = input;
  if (step === 'consent') return path === routes.consent ? STAY : go(routes.consent);
  if (step === 'name') return path === routes.yourName ? STAY : go(routes.yourName);
  const offered = offerInvite(input);
  if (offered) return offered;
  if (step === 'ready') return DONE_PATHS.includes(path) ? go(routes.home) : STAY;
  const { paths, home } = STEP_PATHS[step];
  return paths.includes(path) ? STAY : go(home);
}

/** What the gate draws: loading, the failure, a redirect, or the screens under it. */
export type GateView =
  | Readonly<{ kind: 'loading' }>
  | Readonly<{ kind: 'failed' }>
  | Readonly<{ kind: 'go'; href: string }>
  | Readonly<{ kind: 'show' }>;

export type GateKnown = Readonly<{
  /** The person as GET /v1/me last answered; undefined until it has. */
  me: Me | undefined;
  /** The last read failed. */
  failed: boolean;
  path: string;
  pendingInvite: string | null;
}>;

const LOADING: GateView = Object.freeze({ kind: 'loading' });
const FAILED: GateView = Object.freeze({ kind: 'failed' });
const SHOW: GateView = Object.freeze({ kind: 'show' });

/**
 * The gate's whole decision. With no answer from the server yet it never shows a screen, whatever
 * else is known: loading, or the failure. With an answer (a later refresh may have failed: the
 * last answer stands) the step decides: a screen the step allows shows, anything else is sent on.
 */
export function gateView({ me, failed, path, pendingInvite }: GateKnown): GateView {
  if (me === undefined) return failed ? FAILED : LOADING;
  const move = gateMove({ step: stepOf(me), path, pendingInvite });
  return move.kind === 'go' ? move : SHOW;
}
