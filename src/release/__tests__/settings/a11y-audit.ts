// The accessibility audit's true negatives (a11y-audit.test.ts, R17), each an exact file and place,
// reviewed, with its reason: an icon-only pressable that is not the IconButton primitive, and the
// one text that does not grow with Dynamic Type. A new one fails the audit until it is moved to the
// primitive (or scales) or is listed here with a reason. A listed one that is gone fails it too.
// The audit's own rules (the 11 pt floor, the least cap, the IconButton file) are in support/a11y.ts.
// The icon set the app draws its icons from is ICON_SET.

import { frozen } from './types';

/**
 * The one icon set (rule 3.6). A pressable that draws a value imported from it, or from one of its
 * paths ('<set>/icons/menu'), draws an icon, as does a tag whose name ends in Icon. An app on
 * another set names that set here.
 */
export const ICON_SET = 'lucide-react-native';

export type A11yRule = 'ICON_ONLY' | 'SCALING_OFF';

export type AllowedA11y = Readonly<{
  file: string;
  /** ICON_ONLY: placeOf's 'Tag in Component'; SCALING_OFF: '<setting>: <value>'. */
  text: string;
  rule: A11yRule;
  reason: string;
}>;

export const ALLOWED: readonly AllowedA11y[] = frozen([
  {
    file: 'src/styles/edges/Lost.tsx',
    text: 'allowFontScaling: false',
    rule: 'SCALING_OFF',
    reason:
      "Lost's huge '404' (US-017f, kept from the template): a mark, not words to read. It is hidden from accessibility (accessibilityElementsHidden, no-hide-descendants), and the screen's title and message under it say the same in Text that scales.",
  },
]);
