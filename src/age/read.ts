// The two platforms' readers of the store's age signal (US-309), pure over the library's call so
// they run in vitest; native.ts (iOS) and native.android.ts wire expo-age-range. Each answers an
// AgeReading and never throws: every failure is a reading of its own, which signal.ts treats as no
// answer. Nothing is logged: a line saying the store answered, or failed, says something about the
// person (rule: the answer is never sent, never logged).
//
// iOS: expo-age-range 0.2.1 answers a made-up lowerBound of 18 on iPhones before iOS 26 (its
// AgeRangeResponse() "simulating an adult"), so the system's version is checked first and those
// phones never call it: too old a phone is no answer, not an adult. The person can decline Apple's
// sheet (ERR_AGE_RANGE_USER_DECLINED). Apple's sheet waits for the person, so no time limit.
// Apple's pages disagree on the upper bound of a person under 18 when 18 is the one gate asked. The
// reference says the gate above them, 18 (AgeRange.upperBound); the guide's sample code and the
// sandbox's table say the last age of their range, 17. readApple takes one off, so both are under 18
// to signal.ts, which keeps one rule for both stores.
// Android: Play Age Signals answers nulls for a person it knows nothing about, and fails with Play's
// own error code for an app not installed from Play, an old Play Store or no network. A Play
// service that never answers is cut off after ANDROID_WAIT_MS.

import { ADULT_AGE, type AgeReading } from './signal';

/** The first iOS with Declared Age Range. */
export const FIRST_IOS_WITH_AGE_RANGE = 26;
/** How long Android's Play service may take before the app carries on without an answer. */
export const ANDROID_WAIT_MS = 10_000;
/** expo-age-range's code for a declined sheet (ios/AgeRangeExceptions.swift). */
export const DECLINED_CODE = 'ERR_AGE_RANGE_USER_DECLINED';

/** What expo-age-range answers (its AgeRangeResponse), read loosely: either bound may be absent. */
export type AgeRangeAnswer = Readonly<{ lowerBound?: number | null; upperBound?: number | null }>;
export type RequestAgeRange = (options: { threshold1: number }) => Promise<AgeRangeAnswer>;

const boundOf = (value: unknown): number | null =>
  typeof value === 'number' && Number.isFinite(value) ? value : null;

/** An answer as a reading; a malformed answer is a range with no bounds (no answer). */
export function readingOf(answer: unknown): AgeReading {
  const fields = answer !== null && typeof answer === 'object' ? (answer as AgeRangeAnswer) : {};
  return {
    kind: 'range',
    lowerBound: boundOf(fields.lowerBound),
    upperBound: boundOf(fields.upperBound),
  };
}

/** Apple's answer as a reading: one off its upper bound, which may be the gate itself (see above). */
function appleReadingOf(answer: unknown): AgeReading {
  const reading = readingOf(answer);
  if (reading.kind !== 'range' || reading.upperBound === null) return reading;
  return { ...reading, upperBound: reading.upperBound - 1 };
}

const codeOf = (error: unknown): unknown =>
  error !== null && typeof error === 'object' ? (error as { code?: unknown }).code : undefined;

/** The major version of iOS's Platform.Version ("26.0.1" → 26); 0 when it cannot be read. */
export function iosMajor(version: unknown): number {
  const major = Number.parseInt(String(version), 10);
  return Number.isFinite(major) ? major : 0;
}

/** Apple's Declared Age Range, asked for 18, on iOS 26 and later only. */
export async function readApple(osVersion: unknown, request: RequestAgeRange): Promise<AgeReading> {
  if (iosMajor(osVersion) < FIRST_IOS_WITH_AGE_RANGE) return { kind: 'unsupported' };
  try {
    return appleReadingOf(await request({ threshold1: ADULT_AGE }));
  } catch (error) {
    return codeOf(error) === DECLINED_CODE ? { kind: 'declined' } : { kind: 'failed' };
  }
}

/** Resolves 'late' once the time is up; the timer is cleared by the caller. */
function lateAfter(ms: number, onTimer: (timer: ReturnType<typeof setTimeout>) => void) {
  return new Promise<'late'>((resolve) => onTimer(setTimeout(() => resolve('late'), ms)));
}

/** Google's Play Age Signals (Android asks no threshold; the library ignores the options). */
export async function readGoogle(
  request: RequestAgeRange,
  waitMs: number = ANDROID_WAIT_MS,
): Promise<AgeReading> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const answer = await Promise.race([
      request({ threshold1: ADULT_AGE }),
      lateAfter(waitMs, (started) => {
        timer = started;
      }),
    ]);
    return answer === 'late' ? { kind: 'failed' } : readingOf(answer);
  } catch {
    // Play's error (not installed from Play, no service, no network): the store gave no answer
    return { kind: 'failed' };
  } finally {
    if (timer !== undefined) clearTimeout(timer);
  }
}
