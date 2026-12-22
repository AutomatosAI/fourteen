// "Let coaches see my week" in Settings, under Health (US-305): off until the person turns it on.
// Turning it on opens the sheet first, which lists the real figures it would send today
// (WeekSheet.tsx); turning it off is at once. Not offered by a server before the health wording
// ("2027-03"): nothing would take the week. Not offered on Android either: nothing read from Health
// Connect goes to a coach (week.ts weekOffered).

import { useState } from 'react';

import { healthOffered } from '../consent/health';
import { useHealthPort } from '../health/use-health';
import { useMe } from '../onboarding/use-me';
import { SwitchRow } from '../ui';
import { COACH_WEEK_COPY } from './strings';
import { setCoachWeek, useCoachWeekOn } from './use-coach-week';
import { weekOffered } from './week';
import { WeekSheet } from './WeekSheet';

export function CoachWeekRow() {
  const me = useMe().data;
  const port = useHealthPort();
  const on = useCoachWeekOn();
  const [open, setOpen] = useState(false);
  if (!weekOffered(port.source)) return null;
  if (me === undefined || !healthOffered(me.consent)) return null;
  return (
    <>
      <SwitchRow
        title={COACH_WEEK_COPY.title}
        detail={on ? COACH_WEEK_COPY.detailOn : COACH_WEEK_COPY.detailOff}
        value={on}
        onChange={(next) => (next ? setOpen(true) : setCoachWeek(false))}
      />
      <WeekSheet visible={open} onClose={() => setOpen(false)} />
    </>
  );
}
