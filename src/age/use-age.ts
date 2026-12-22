// The store's age signal wired to the app (US-309): one AgeCheck over the platform's reader
// (native.ts) and the encrypted store (src/storage/mmkv.ts), the phone's mark as React state for the
// signed-out layout (app/(auth)/_layout.tsx), Continue on "Who it's for", and the read again at the
// next open on "Fourteen is for 18 and over". check.ts holds the rules; this file only wires.

import { useCallback, useEffect, useState, useSyncExternalStore } from 'react';

import { appStorage } from '../storage/mmkv';
import { createAgeCheck } from './check';
import { readAgeSignal } from './native';
import { mayCarryOn } from './signal';

const appAgeCheck = createAgeCheck({ read: readAgeSignal, storage: appStorage });

let listeners: readonly (() => void)[] = [];
/** Set once this launch has read the signal on the way to sign-up: no second read at its screen. */
let decidedThisLaunch = false;
let readAgainStarted = false;

function subscribe(listener: () => void): () => void {
  listeners = [...listeners, listener];
  return () => {
    listeners = listeners.filter((listed) => listed !== listener);
  };
}

function changed(): void {
  for (const listener of listeners) listener();
}

/** True while the phone keeps "under 18": the signed-out screens give way to the one that says so. */
export function useUnder18(): boolean {
  return useSyncExternalStore(subscribe, appAgeCheck.marked);
}

/**
 * Continue on "Who it's for": reads the signal (once a launch), then goes on to sign-up, or keeps
 * the mark, which the layout turns into "Fourteen is for 18 and over".
 */
export function useContinueToSignUp(goOn: () => void): {
  readonly checking: boolean;
  readonly go: () => void;
} {
  const [checking, setChecking] = useState(false);
  const go = useCallback(() => {
    setChecking(true);
    void appAgeCheck.beforeSignUp().then((decision) => {
      decidedThisLaunch = true;
      setChecking(false);
      if (mayCarryOn(decision)) goOn();
      else changed();
    });
  }, [goOn]);
  return { checking, go };
}

/**
 * On "Fourteen is for 18 and over" at an open with the mark already kept: one read again this
 * launch; a clear 18 or over takes the mark away and calls leave(), and nothing else does.
 */
export function useReadAgainAtOpen(leave: () => void): void {
  useEffect(() => {
    if (decidedThisLaunch || readAgainStarted) return;
    readAgainStarted = true;
    void appAgeCheck.readAgain().then((stillUnder18) => {
      changed();
      if (!stillUnder18) leave();
    });
  }, [leave]);
}
