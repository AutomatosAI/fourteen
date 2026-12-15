// The navigators' grounds in the look on screen: every stack's content and the tabs' scenes sit
// on the look's page, so nothing of the router's own light grey shows while a screen lays out or
// slides in (ground.ts stackOptions and tabOptions). Memoised on the page, so a navigator's
// options change only when the look or the scheme does.

import { useMemo } from 'react';

import { useTokens } from '../theme';
import { stackOptions, tabOptions } from './ground';

export function useStackOptions<T extends object>(base: T) {
  const page = useTokens().colours.background;
  return useMemo(() => stackOptions(base, page), [base, page]);
}

export function useTabOptions<T extends object>(base: T) {
  const page = useTokens().colours.background;
  return useMemo(() => tabOptions(base, page), [base, page]);
}
