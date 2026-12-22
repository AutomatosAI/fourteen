// Report this, on the group's week and on each of its recipes: a report names the week's dinners by
// their id (docs/api.md, Report).

import { useState } from 'react';

import { ReportSheet } from '../reports/ReportSheet';
import { Button } from '../ui';
import { GROUP_WEEK_COPY } from './strings';

export function ReportDinners({ dinnersId }: { readonly dinnersId: string }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button
        label={GROUP_WEEK_COPY.report}
        variant="ghost"
        onPress={() => setOpen(true)}
        fullWidth
      />
      <ReportSheet
        visible={open}
        target={{ kind: 'dinners', dinnersId }}
        onClose={() => setOpen(false)}
      />
    </>
  );
}
