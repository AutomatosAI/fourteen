// The theme for the whole app (PRD-001 §4.6, D59): ThemeProvider holds the phone's Light / Dark /
// System choice (System unless one is kept: nothing in the app offers the choice yet) and hands
// every screen its tokens through useTokens(). System follows the phone's appearance
// (useColorScheme re-renders on a change); a fixed choice is also set on the windows
// (Appearance.setColorScheme) so the keyboard, alerts and pickers match the app. The choice lives
// in the encrypted MMKV store; the logic is in theme-choice.ts with its tests. The style is
// Fourteen's one look (provider/resolve.ts); its own colour roles are read through useRoles().

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import { Appearance, useColorScheme } from 'react-native';

import type { KeyValueStorage } from '../storage/encrypted-storage';
import { appStorage } from '../storage/mmkv';
import { StyleContext } from './provider/context';
import { useReduceMotion } from './provider/reduce-motion';
import { resolveStyle, type Layout, type ResolvedStyle } from './provider/resolve';
import {
  appearanceOverride,
  readThemeChoice,
  saveThemeChoice,
  type ThemeChoice,
} from './theme-choice';
import { FOURTEEN_ROLES, type FourteenRoles } from './tokens/fourteen-roles';
import type { ColourScheme, Tokens } from './tokens';

export type Theme = {
  readonly choice: ThemeChoice;
  readonly scheme: ColourScheme;
  readonly tokens: Tokens;
  readonly setChoice: (choice: ThemeChoice) => void;
};

const ThemeContext = createContext<Theme | null>(null);

type ThemeProviderProps = {
  readonly children: ReactNode;
  /** The store for the choice; the app's encrypted MMKV store when omitted. */
  readonly storage?: KeyValueStorage;
};

export function ThemeProvider({ children, storage }: ThemeProviderProps) {
  const store = useMemo(() => storage ?? appStorage(), [storage]);
  const [choice, setChoiceState] = useState<ThemeChoice>(() => readThemeChoice(store));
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

  const style = useMemo(
    () => resolveStyle({ scheme: choice, systemScheme: system, reduceMotion }),
    [choice, system, reduceMotion],
  );
  const theme = useMemo<Theme>(
    () => ({ choice, scheme: style.tone, tokens: style.tokens, setChoice }),
    [choice, style, setChoice],
  );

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

/** Fourteen's own colour roles for the scheme on screen (tokens/fourteen-roles.ts). */
export function useRoles(): FourteenRoles {
  return FOURTEEN_ROLES[useStyle().tone];
}
