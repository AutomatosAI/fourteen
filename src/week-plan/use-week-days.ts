// What the week screen takes from Today: the day it is on the group's clock, whether the person does
// dry days, and the days they have trained on this week, from the answer Today already holds. One read on an earlier day says
// neither: the phone's own date is used until a fresh one comes (week.ts). The clock ticks, so a
// screen left open past midnight moves on.

import { useNow, useToday } from '../today/use-today';
import { readOnSameDay } from '../today/dry-card';
import { todayFor, trainedDates } from './week';

export function useWeekDays() {
  const now = useNow();
  const query = useToday();
  const read =
    query.data !== undefined && readOnSameDay(now, query.dataUpdatedAt) ? query.data : null;
  // a read from an earlier day still says whether the person does dry days
  const doingDry = query.data?.dry.doing ?? false;
  return { now, doingDry, today: todayFor(read?.date ?? null, now), trained: trainedDates(read) };
}
