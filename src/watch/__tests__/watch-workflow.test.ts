// .github/workflows/watch.yml (PRD-009): the only place the watch's Swift is read before the long
// compile. Held here: it starts on a push that touches the watch and on nothing else, reads the
// repository and nothing more, holds no secret, uses the Xcode the compile uses, and reads every Swift
// file of the app and the face. Its actions' pins are workflow-pins.test.ts's.

import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';

import { describe, expect, it } from 'vitest';
import { parse } from 'yaml';

import { PROJECT_ROOT } from '../../config/__tests__/app-json';

type Job = {
  'runs-on': string;
  'timeout-minutes'?: number;
  env?: Record<string, string>;
  steps: { run?: string }[];
};
type Workflow = { on: unknown; permissions: unknown; jobs: Record<string, Job> };

const read = (file: string) => readFileSync(path.join(PROJECT_ROOT, file), 'utf8');
const text = read('.github/workflows/watch.yml');
const { on, permissions, jobs } = parse(text) as Workflow;
const runs = (job: string) => (jobs[job]?.steps ?? []).map((step) => step.run ?? '').join('\n');
const XCODE = /xcode-select -s (\S+)/;

describe('Watch', () => {
  it('starts on a push that touches the watch, and on nothing else', () => {
    expect(on).toEqual({
      push: {
        paths: [
          'targets/watch/**',
          'targets/watch-widgets/**',
          'src/watch/**',
          '.github/workflows/watch.yml',
        ],
      },
    });
  });

  it('reads only, holds no secret, and lets no failure pass', () => {
    expect(permissions).toEqual({ contents: 'read' });
    expect(text).not.toMatch(/secrets\.|GITHUB_TOKEN|continue-on-error|\|\| true/);
    for (const job of Object.values(jobs)) expect(job['timeout-minutes']).toBeGreaterThan(0);
  });

  it('tests the logic on Linux, where none of Apple’s screens or sensors exists', () => {
    expect(jobs.logic?.['runs-on']).toBe('ubuntu-24.04');
    expect(runs('logic')).toContain('swift test --package-path targets/watch/Core');
  });

  it('reads the types with the compile’s own Xcode, for the lowest watchOS', () => {
    const compile = read('.github/workflows/native-compile.yml');
    expect(XCODE.exec(runs('types'))?.[1]).toBe(XCODE.exec(compile)?.[1]);
    expect(jobs.types?.env?.TARGET).toBe('arm64-apple-watchos10.0-simulator');
    expect(runs('types').match(/swiftc -typecheck -parse-as-library/g)).toHaveLength(3);
  });

  // A folder of Swift under targets/ that neither job reads would be checked by nothing.
  it('reads every folder of the watch’s Swift', () => {
    const watch = readdirSync(path.join(PROJECT_ROOT, 'targets')).filter((folder) =>
      folder.startsWith('watch'),
    );
    expect(watch.sort()).toEqual(['watch', 'watch-widgets']);
    for (const folder of watch) expect(runs('types')).toContain(`find targets/${folder} -name`);
  });
});
