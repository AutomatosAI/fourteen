// The launch screen can never stay up: held once at module scope, hidden by the first of the root
// ground, the root error screen and a fallback timer that runs whatever happened behind it; hidden
// once only; a port that fails logged, and a hide that failed tried again by the next caller.
// The wiring is read from the source: the root layout holds it at module scope, outside every
// provider, and exports an ErrorBoundary whose screen hides it.

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { codeOf } from '../../../release/__tests__/support/code';
import { logger } from '../../../lib/logger';
import { LAUNCH_FALLBACK_MS, createLaunchScreen } from '../launch-screen';

function ports(fail: { hold?: boolean; hide?: boolean } = {}) {
  const calls: string[] = [];
  const value = {
    hold: async () => {
      calls.push('hold');
      if (fail.hold) throw new Error('no splash module');
    },
    hide: async () => {
      calls.push('hide');
      if (fail.hide) throw new Error('no splash module');
    },
  };
  return { calls, value };
}

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('the launch screen', () => {
  it('is hidden by the fallback after about three seconds when nothing else hides it', async () => {
    const screen = ports();
    createLaunchScreen(screen.value).hold();
    expect(LAUNCH_FALLBACK_MS).toBe(3000);
    await vi.advanceTimersByTimeAsync(LAUNCH_FALLBACK_MS - 1);
    expect(screen.calls).toEqual(['hold']);
    await vi.advanceTimersByTimeAsync(1);
    expect(screen.calls).toEqual(['hold', 'hide']);
  });

  it('is hidden once: the fallback does nothing after the ground has hidden it', async () => {
    const screen = ports();
    const launch = createLaunchScreen(screen.value);
    launch.hold();
    launch.hide();
    launch.hide();
    await vi.advanceTimersByTimeAsync(LAUNCH_FALLBACK_MS * 2);
    expect(screen.calls).toEqual(['hold', 'hide']);
  });

  it('still starts the fallback when it could not be held, and logs it', async () => {
    const warn = vi.spyOn(logger, 'warn').mockImplementation(() => undefined);
    const screen = ports({ hold: true });
    createLaunchScreen(screen.value).hold();
    await vi.advanceTimersByTimeAsync(LAUNCH_FALLBACK_MS);
    expect(screen.calls).toEqual(['hold', 'hide']);
    expect(warn).toHaveBeenCalledTimes(1);
  });

  it('logs a hide that failed and lets the next caller try again', async () => {
    const warn = vi.spyOn(logger, 'warn').mockImplementation(() => undefined);
    const screen = ports({ hide: true });
    const launch = createLaunchScreen(screen.value);
    launch.hide();
    await vi.advanceTimersByTimeAsync(0);
    launch.hide();
    await vi.advanceTimersByTimeAsync(0);
    expect(screen.calls).toEqual(['hide', 'hide']);
    expect(warn).toHaveBeenCalledTimes(2);
  });
});

describe('the root wiring', () => {
  const layout = codeOf('app/_layout.tsx');
  const theme = codeOf('src/styles/theme.tsx');
  const rootError = codeOf('src/app-state/RootError.tsx');

  it('holds the launch screen at module scope, outside every provider and component', () => {
    expect(layout).toMatch(/^launchScreen\.hold\(\);$/m);
    expect(layout.indexOf('launchScreen.hold()')).toBeLessThan(layout.indexOf('function '));
    expect(layout).not.toMatch(/preventAutoHideAsync/);
    expect(theme).not.toMatch(/preventAutoHideAsync|expo-splash-screen/);
  });

  it('exports the root ErrorBoundary, whose screen hides the launch screen and can be read', () => {
    expect(layout).toMatch(
      /export function ErrorBoundary\(props: ErrorBoundaryProps\) \{\s*return \(?<RootError \{\.\.\.props\} ?\/>\)?;/,
    );
    expect(rootError).toMatch(/useEffect\(\(\) => \{\s*launchScreen\.hide\(\);/);
    expect(rootError).toMatch(/<ErrorState error=\{error\} onRetry=/);
    expect(rootError).not.toMatch(/appStorage|useTheme|useTokens/);
  });

  it('paints the ground through the one painter, which hides the launch screen', () => {
    expect(theme).toMatch(
      /createGroundPainter\(\{[\s\S]*hideSplash: \(\) => launchScreen\.hide\(\)/,
    );
  });
});
