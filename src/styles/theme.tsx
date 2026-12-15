// The theme for the whole app (PRD-001 §4.6, D59): ThemeProvider holds the phone's two choices,
// the look (Night match unless one is kept) and Light / Dark / System (System unless one is kept),
// both set in Settings' Appearance, and hands every screen its tokens through useTokens() and the
// app's own roles through useRoles(). System follows the phone's appearance (useColorScheme
// re-renders on a change); a fixed choice is also set on the windows (Appearance.setColorScheme)
// so the keyboard, alerts and pickers match the app. Both choices live in the encrypted MMKV store
// and are read before the first frame; the logic is in look-choice.ts and theme-choice.ts with
// their tests. The root view behind every screen takes the look's page, and the launch screen
// stays up until it has (ground/system-ground.ts).

import * as SplashScreen from 'expo-splash-screen';
import * as SystemUI from 'expo-system-ui';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import type { ReactNode } from 'react';
import { Appearance, useColorScheme } from 'react-native';

import type { KeyValueStorage } from '../storage/encrypted-storage';
import { appStorage } from '../storage/mmkv';
import { paintSystemGround, type GroundPorts } from './ground/system-ground';
import { readLook, saveLook } from './look-choice';
import { StyleContext } from './provider/context';
import { useReduceMotion } from './provider/reduce-motion';
import { resolveStyle, type Layout, type ResolvedStyle } from './provider/resolve';
import {
  appearanceOverride,
  readThemeChoice,
  saveThemeChoice,
  type ThemeChoice,
} from './theme-choice';
import type { FourteenRoles } from './tokens/fourteen-roles';
import type { ColourScheme, LookId, Tokens } from './tokens';

export type Theme = {
  readonly choice: ThemeChoice;
  readonly scheme: ColourScheme;
  readonly tokens: Tokens;
  readonly setChoice: (choice: ThemeChoice) => void;
  /** The look the person picked: Night match, Racing green, Late licence or Classic. */
  readonly look: LookId;
  readonly setLook: (look: LookId) => void;
};

const GROUND_PORTS: GroundPorts = Object.freeze({
  setBackground: (colour: string) => SystemUI.setBackgroundColorAsync(colour),
  hideSplash: () => SplashScreen.hideAsync(),
});

/** The root view in the look's page, and the launch screen hidden once it is. */
function useSystemGround(colour: string) {
  const painted = useRef(false);
  useEffect(() => {
    const first = !painted.current;
    painted.current = true;
    void paintSystemGround(GROUND_PORTS, colour, first);
  }, [colour]);
}

const ThemeContext = createContext<Theme | null>(null);

type ThemeProviderProps = {
  readonly children: ReactNode;
  /** The store for the choice; the app's encrypted MMKV store when omitted. */
  readonly storage?: KeyValueStorage;
};

export function ThemeProvider({ children, storage }: ThemeProviderProps) {
  const store = useMemo(() => storage ?? appStorage(), [storage]);
  const [choice, setChoiceState] = useState<ThemeChoice>(() => readThemeChoice(store));
  const [look, setLookState] = useState<LookId>(() => readLook(store));
  const system = useColorScheme();
  const reduceMotion = useReduceMotion();

  useEffect(() => {
    Appearance.setColorScheme(appearanceOverride(choice));
  }, [choice]);

  const setChoice = useCallback(
    (next: ThemeChoice) => {
      saveThemeChoice(store, next);
      setChoiceState(next);
    },
    [store],
  );
  const setLook = useCallback(
    (next: LookId) => {
      saveLook(store, next);
      setLookState(next);
    },
    [store],
  );

  const style = useMemo(
    () => resolveStyle({ look, scheme: choice, systemScheme: system, reduceMotion }),
    [look, choice, system, reduceMotion],
  );
  const theme = useMemo<Theme>(
    () => ({ choice, scheme: style.tone, tokens: style.tokens, setChoice, look, setLook }),
    [choice, style, setChoice, look, setLook],
  );
  useSystemGround(style.tokens.colours.background);

  return (
    <ThemeContext.Provider value={theme}>
      <StyleContext.Provider value={style}>{children}</StyleContext.Provider>
    </ThemeContext.Provider>
  );
}

/** The choice, the scheme it resolves to and the setter. */
export function useTheme(): Theme {
  const theme = useContext(ThemeContext);
  if (!theme) throw new Error('useTheme must be used within ThemeProvider');
  return theme;
}

/** The style the app paints. */
export function useStyle(): ResolvedStyle {
  const style = useContext(StyleContext);
  if (!style) throw new Error('useStyle must be used within ThemeProvider');
  return style;
}

/** The layout the app paints: Fourteen's, the one there is. */
export function useLayout(): Layout {
  return useStyle().layout;
}

/** The tokens every screen reads: colours, radii, spacing, shadows and type. */
export function useTokens(): Tokens {
  return useStyle().tokens;
}

/** Fourteen's own colour roles for the look and scheme on screen (tokens/fourteen-roles.ts). */
export function useRoles(): FourteenRoles {
  return useStyle().roles;
}
