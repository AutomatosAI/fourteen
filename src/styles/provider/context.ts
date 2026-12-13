// The style provider's context: the ResolvedStyle the app paints, set once by ThemeProvider
// (theme.tsx). useStyle() and useTokens() in theme.tsx read it.

import { createContext } from 'react';

import type { ResolvedStyle } from './resolve';

export const StyleContext = createContext<ResolvedStyle | null>(null);
