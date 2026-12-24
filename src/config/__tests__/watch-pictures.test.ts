// .github/workflows/watch-pictures.yml (PRD-009): pictures of the watch app in a simulator, looked at
// before a build is paid for. Held here: it starts only by hand, reads the repository and nothing
// more, holds no secret, signs nothing, and keeps the pictures and nothing else. Its actions' pins
// are workflow-pins.test.ts's.

import { readFileSync } from 'node:fs';
import path from 'node:path';

import { describe, expect, it } from 'vitest';
import { parse } from 'yaml';

import { PROJECT_ROOT } from './app-json';

type Step = {
  uses?: string;
  run?: string;
  'timeout-minutes'?: number;
  with?: Record<string, unknown>;
};
type Job = {
  if?: string;
  'runs-on': string;
  'timeout-minutes'?: number;
  strategy?: unknown;
  steps: Step[];
};
type Workflow = { on: unknown; permissions: unknown; jobs: Record<string, Job> };

const read = (file: string) => readFileSync(path.join(PROJECT_ROOT, file), 'utf8');
const text = read('.github/workflows/watch-pictures.yml');
const workflow = parse(text) as Workflow;
const job = workflow.jobs.pictures;

const swift = read('targets/watch/Screens/Pictures.swift');
const made = /enum Picture: String \{([\s\S]*?)@MainActor/.exec(swift)?.[1] ?? '';
/** Every screen the made-up watch can show. */
const names = [...made.matchAll(/case ([^\n]+)/g)].flatMap((row) => (row[1] ?? '').split(', '));

describe('Watch pictures', () => {
  it('starts only by hand (the button, or its label), never from a fork, and reads only', () => {
    expect(workflow.on).toEqual({ workflow_dispatch: null, pull_request: { types: ['labeled'] } });
    expect(Object.keys(workflow.jobs)).toEqual(['pictures']);
    expect(job?.if).toBe(
      "github.event_name == 'workflow_dispatch' || (github.event.label.name == 'watch-pictures' && github.event.pull_request.head.repo.full_name == github.repository)",
    );
    expect(workflow.permissions).toEqual({ contents: 'read' });
  });

  it('holds no secret and signs nothing', () => {
    expect(text).not.toMatch(/secrets\.|GITHUB_TOKEN|EXPO_TOKEN|continue-on-error|\|\| true/);
    const compile = job?.steps.find((step) => step.run?.includes('xcodebuild'))?.run ?? '';
    expect(compile).toContain('-target FourteenWatch');
    expect(compile).toContain('CODE_SIGNING_ALLOWED=NO');
  });

  it('keeps the pictures for a week, and nothing else', () => {
    const kept = (job?.steps ?? []).filter((step) => step.uses?.includes('upload-artifact'));
    expect(kept.map((step) => step.with)).toEqual([
      {
        name: 'watch-pictures-${{ matrix.size }}',
        path: '${{ runner.temp }}/watch-pictures',
        'if-no-files-found': 'error',
        'retention-days': 7,
      },
    ]);
  });

  it('takes one of every screen the made-up watch can show', () => {
    const list = /pictures=\(([\s\S]*?)\n\)/.exec(read('scripts/watch-pictures.sh'))?.[1] ?? '';
    const taken = [...list.matchAll(/'([^']+)'|([\w-]+)/g)].map((one) => one[1] ?? one[2] ?? '');
    expect(names.length).toBeGreaterThan(30);
    expect(taken.filter((one) => !one.includes(' ')).sort()).toEqual([...names].sort());
    expect(taken.filter((one) => !names.includes(one.split(' ')[0] ?? ''))).toEqual([]);
    expect(text).toContain('SWIFT_ACTIVE_COMPILATION_CONDITIONS="PICTURES FACES"');
  });

  it('keeps what it has when a screen never finishes: the pictures stop before the job does', () => {
    const taking = job?.steps.find((step) => step.run?.includes('watch-pictures.sh'));
    expect(taking?.['timeout-minutes']).toBeGreaterThan(0);
    expect(taking?.['timeout-minutes']).toBeLessThan(job?.['timeout-minutes'] ?? 0);
  });

  it('takes the smallest watch and the largest, each on its own, and a few of those between', () => {
    expect(job?.strategy).toEqual({
      'fail-fast': false,
      matrix: { size: ['40mm', '49mm', '42mm 44mm 46mm'] },
    });
    const script = read('scripts/watch-pictures.sh');
    expect(script).toContain('Apple Watch SE 3 (40mm)');
    expect(script).toContain('Apple Watch Ultra 3 (49mm)');
    const between = /between=\(([^)]*)\)/.exec(script)?.[1]?.split(' ') ?? [];
    expect(between.length).toBeGreaterThan(5);
    expect(between.filter((one) => !names.includes(one))).toEqual([]);
  });
});
