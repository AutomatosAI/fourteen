// The looks as Settings draws them, pure: each look's name and the few colours its small drawing
// is painted in, taken from THAT look's own tokens in the scheme on screen, so a person sees each
// look as it would be before picking it. The drawing is decoration (rule 10.6): the name says the
// look, and the radio says which one is picked.

import { LOOK_IDS, LOOK_ROLES, tokensFor, type ColourScheme, type LookId } from '../styles/tokens';
import { SETTINGS_COPY } from './strings';

export type LookPreviewPaint = Readonly<{
  page: string;
  card: string;
  line: string;
  dry: string;
  session: string;
  crown: string;
}>;

export type LookOption = Readonly<{
  look: LookId;
  name: string;
  paint: LookPreviewPaint;
}>;

export function previewPaint(look: LookId, scheme: ColourScheme): LookPreviewPaint {
  const { colours } = tokensFor(look, scheme);
  const roles = LOOK_ROLES[look][scheme];
  return Object.freeze({
    page: colours.background,
    card: colours.card,
    line: colours.border,
    dry: roles.dry,
    session: roles.session,
    crown: roles.crown,
  });
}

/** Every look, in the picker's order, painted in the scheme on screen. */
export function lookOptions(scheme: ColourScheme): readonly LookOption[] {
  return Object.freeze(
    LOOK_IDS.map((look) =>
      Object.freeze({ look, name: SETTINGS_COPY.looks[look], paint: previewPaint(look, scheme) }),
    ),
  );
}
