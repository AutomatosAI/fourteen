// .github/workflows/store-scan.yml: the app read against the stores' rules on every pull request.
// Held here: it reads the repository and nothing more, holds no secret, keeps and ships nothing,
// makes both phones' projects on the runner, and runs an outside scanner at one full commit only.
// Its actions' pins are workflow-pins.test.ts's; its parts are scripts/__tests__/store-scan.test.ts's.

import { readFileSync } from 'node:fs';
import path from 'node:path';

import { describe, expect, it } from 'vitest';
import { parse } from 'yaml';

import { PROJECT_ROOT } from './app-json';

type Step = { name?: string; uses?: string; run?: string; with?: Record<string, unknown> };
type Workflow = {
  on: unknown;
  permissions: unknown;
  env: Record<string, string>;
  jobs: Record<string, { 'runs-on': string; 'timeout-minutes'?: number; steps: Step[] }>;
};

const read = (file: string): string =>
  readFileSync(path.join(PROJECT_ROOT, '.github/workflows', file), 'utf8');
const text = read('store-scan.yml');
const workflow = parse(text) as Workflow;
const steps = Object.values(workflow.jobs).flatMap((job) => job.steps);
const runs = steps.flatMap((step) => (step.run === undefined ? [] : [step.run]));

describe('Store scan', () => {
  it('runs on every pull request and by hand, and reads only', () => {
    expect(workflow.on).toEqual({ pull_request: null, workflow_dispatch: null });
    expect(workflow.permissions).toEqual({ contents: 'read' });
  });

  it('holds no secret: the placeholders ci.yml uses, nothing from the secrets store', () => {
    expect(text).not.toMatch(/secrets\.|GITHUB_TOKEN|EXPO_TOKEN/);
    expect(workflow.env).toMatchObject((parse(read('ci.yml')) as Workflow).env);
    const checkouts = steps.filter((step) => step.uses?.startsWith('actions/checkout@'));
    expect(checkouts).toHaveLength(2);
    for (const { with: given } of checkouts) expect(given?.['persist-credentials']).toBe(false);
  });

  it('keeps nothing and ships nothing', () => {
    expect(text).not.toMatch(/upload-artifact|eas-cli|expo-github-action|\beas\s|fastlane/i);
  });

  it('saves no cache: the outside scanner has run by then, and other workflows read it', () => {
    expect(steps.filter((step) => step.uses?.startsWith('actions/cache'))).toEqual([]);
    expect(steps.filter((step) => step.with?.cache !== undefined)).toEqual([]);
  });

  it('makes both projects from a clean install, on Linux, with a time limit', () => {
    const [job] = Object.values(workflow.jobs);
    expect(job?.['runs-on']).toBe('ubuntu-24.04');
    expect(job?.['timeout-minutes']).toBeGreaterThan(0);
    expect(runs).toContain('npm ci --ignore-scripts');
    expect(runs).toContain('npx expo prebuild --platform all --no-install');
  });

  it('runs the scanner at a full commit, never a branch or a tag, from outside the repository', () => {
    const scanner = steps.find((step) => step.with?.repository !== undefined)?.with;
    expect(scanner?.repository).toBe('mjmirza/app-store-compliance');
    expect(scanner?.ref).toMatch(/^[0-9a-f]{40}$/);
    expect(runs.at(-1)).toContain('scripts/store-scan/scan.mjs --scanner .scanner');
  });
});
