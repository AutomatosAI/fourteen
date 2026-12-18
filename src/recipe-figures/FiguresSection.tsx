// Settings' Recipes section (PRD-005 US-507): Show calories on recipes, on until the person turns it
// off, kept on this phone only (switch.ts). Off hides every recipe's figure at once.

import { Section, SwitchRow } from '../ui';
import { FIGURES_COPY } from './strings';
import { setShowFigures, useShowFigures } from './use-figures';

export function FiguresSection() {
  const on = useShowFigures();
  return (
    <Section title={FIGURES_COPY.section}>
      <SwitchRow
        title={FIGURES_COPY.switchTitle}
        detail={FIGURES_COPY.switchDetail}
        value={on}
        onChange={setShowFigures}
      />
    </Section>
  );
}
