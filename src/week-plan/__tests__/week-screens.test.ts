// How the week's screens are put together (PRD-004 US-401), read from their source as the other
// screen audits are: the suggestion's line as the PRD has it and no AI caption anywhere, the wording
// asked for before a week is kept, and the card and the screen gone against an older server.

import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';

import { describe, expect, it } from 'vitest';

import { WEEK_PLAN_COPY } from '../strings';

const DIR = path.resolve(__dirname, '..');
const read = (file: string) => readFileSync(path.join(DIR, file), 'utf8');
const files = readdirSync(DIR).filter((file) => /\.tsx?$/.test(file));

describe('the week’s screens', () => {
  it('says where the suggestion comes from, and never that a model wrote it', () => {
    expect(WEEK_PLAN_COPY.suggested).toBe(
      'Suggested from your target and the days you usually train.',
    );
    for (const file of files)
      expect(read(file), file).not.toMatch(/writtenByAi|[Ww]ritten by AI|AiCaption/);
  });

  it('asks for the wording before a week is kept, and again when the server asks for it', () => {
    const screen = read('use-week-screen.ts');
    expect(screen).toContain('more.first(() => run(days, null))');
    expect(screen).toContain('if (isMoreRefusal(error)) more.ask(() => run(days, drops))');
    expect(read('WeekScreen.tsx')).toContain('<MoreFirstSheet more={screen.more}');
  });

  it('shows nothing of it against a server without the week ahead', () => {
    expect(read('WeekAheadCard.tsx')).toContain(
      'if (!offered || !readOnSameDay(now, readAt)) return null',
    );
    expect(read('WeekScreen.tsx')).toContain(
      'if (!offered) return <Redirect href={routes.home} />',
    );
    expect(read('use-week-plan.ts')).toContain('enabled: offered');
  });

  it('has the programme’s next session on this week, and gives the suggested days its type', () => {
    expect(read('WeekScreen.tsx')).toContain(
      '{week === weeksFrom(today).current ? <NextSessionCard /> : null}',
    );
    expect(read('use-week-screen.ts')).toContain('days: withSessions(seen.days, followed)');
  });

  it('has the dinners for the week on it', () => {
    expect(read('WeekScreen.tsx')).toContain('<DinnersCard week={week} />');
  });
});
