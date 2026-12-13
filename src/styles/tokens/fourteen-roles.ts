// Fourteen's own named colour roles, beside the shared ones (docs/app-standard.md rule 1.2: an app
// may add named roles of its own in files beside the palette; it never renames or drops a shared
// one). They are the design file's extra roles (fourteen-source.ts), per scheme: the pale fills,
// the scrim behind sheets, the dot board's three dots, and the initials' six fills and their ink.
// A screen reads them through useRoles() (theme.tsx), never as a colour.

import {
  FOURTEEN_DARK_SOURCE,
  FOURTEEN_LIGHT_SOURCE,
  type FourteenSource,
} from './fourteen-source';
import type { ColourScheme } from './types';

export type FourteenRoleName =
  | 'accentSubtle'
  | 'infoSubtle'
  | 'warningSubtle'
  | 'scrim'
  | 'dotLit'
  | 'dotUnlit'
  | 'dotInk'
  | 'avatar1'
  | 'avatar2'
  | 'avatar3'
  | 'avatar4'
  | 'avatar5'
  | 'avatar6'
  | 'avatarForeground';

export type FourteenRoles = Readonly<Record<FourteenRoleName, string>>;

function roles(source: FourteenSource): FourteenRoles {
  return Object.freeze({
    accentSubtle: source['accent-subtle'],
    infoSubtle: source['info-subtle'],
    warningSubtle: source['warning-subtle'],
    scrim: source.scrim,
    dotLit: source['dot-lit'],
    dotUnlit: source['dot-unlit'],
    dotInk: source['dot-ink'],
    avatar1: source['avatar-1'],
    avatar2: source['avatar-2'],
    avatar3: source['avatar-3'],
    avatar4: source['avatar-4'],
    avatar5: source['avatar-5'],
    avatar6: source['avatar-6'],
    avatarForeground: source['avatar-foreground'],
  });
}

export const FOURTEEN_ROLES: Readonly<Record<ColourScheme, FourteenRoles>> = Object.freeze({
  light: roles(FOURTEEN_LIGHT_SOURCE),
  dark: roles(FOURTEEN_DARK_SOURCE),
});

/** The six initials fills, in the file's order (avatar-3 is the person's own). */
export const AVATAR_ROLES: readonly FourteenRoleName[] = Object.freeze([
  'avatar1',
  'avatar2',
  'avatar3',
  'avatar4',
  'avatar5',
  'avatar6',
]);
