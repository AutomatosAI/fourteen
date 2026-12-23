// Coaches on an iPad (PRD-009 US-906): when wide, the coaches beside the thread; narrower, the list,
// and each thread on its own screen. What is typed stays with its coach and on screen.

import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const read = (file: string) => readFileSync(resolve(__dirname, '..', file), 'utf8');
const place = read('CoachesScreen.tsx');
const thread = read('ThreadScreen.tsx');

describe('the coaches beside the thread', () => {
  it('draws the list first and the thread second, on the list’s screen and a thread’s', () => {
    expect(place).toContain('<TwoColumns');
    expect(place).toContain('narrow={view.narrow}');
    expect(place).toContain('<ThreadPane key={shown} coach={shown}');
    expect(read('ThreadRoute.tsx')).toContain('<CoachesScreen key={coach} initial={coach} />');
    expect(place).toContain("width={view.wide ? 'full' : 'reading'}");
  });

  it('opens a row beside the list when wide, and on its own screen otherwise', () => {
    expect(place).toContain('view.open(coach, threadPath(coach))');
    expect(place).toContain('selected={beside}');
    // the look paints a selected card as any other: the place lights it itself
    expect(place).toContain('style={beside ? lit : undefined}');
  });

  it('keeps a thread with words or a photo in it on screen when the window narrows', () => {
    expect(thread).toContain("const holding = text !== '' || draft !== null;");
    expect(thread).toMatch(/if \(holding\) onPick\(coach\);/);
  });
});
