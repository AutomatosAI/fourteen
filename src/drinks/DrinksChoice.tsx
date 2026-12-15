// Your targets' drinks row (PRD-002 US-208), under the dry days switch while it is on: what a
// usual week was, or "Off", opening the same sheet as Me's tile.

import { useState } from 'react';

import { Card, ListRow } from '../ui';
import { DrinksSheet } from './DrinksSheet';
import { DRINKS_COPY } from './strings';
import { useDrinks } from './use-drinks';

export function DrinksChoice() {
  const usual = useDrinks();
  const [open, setOpen] = useState(false);
  return (
    <Card padding="space2">
      <ListRow
        title={DRINKS_COPY.row}
        summary={usual === null ? DRINKS_COPY.rowOff : DRINKS_COPY.rowOn(usual.perWeek)}
        onPress={() => setOpen(true)}
      />
      <DrinksSheet visible={open} kept={usual} onClose={() => setOpen(false)} />
    </Card>
  );
}
