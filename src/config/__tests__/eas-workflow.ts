// Reads an EAS workflow file (.eas/workflows) for the release tests: eas-release.test.ts (iOS, the
// pull request check, the triggers) and eas-android.test.ts (the Android deliveries).
// `yaml` is metro-config's YAML parser (Expo's bundler), already installed: no new dependency.

import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';

import { parse } from 'yaml';
import { z } from 'zod';

import { PROJECT_ROOT } from './app-json';

export const WORKFLOWS_DIR = '.eas/workflows';
// EAS rejects a workflow file over 16 KiB (docs.expo.dev/eas/workflows/syntax, 'Workflow files').
export const MAX_WORKFLOW_BYTES = 16 * 1024;
export const RELEASE_CHECK = 'Check the release environment (no secret in an EXPO_PUBLIC_ value)';
export const HEAD_CHECK = 'Stop if main has moved on (its own run ships this change too)';
/** The one trigger a workflow that builds, submits or publishes may have: started by hand. */
export const BY_HAND_ONLY = { workflow_dispatch: {} };
/** Job types that ship something: a build spends quota, a submit or an update reaches phones. */
export const SHIPPING_JOB_TYPES = ['build', 'submit', 'update', 'testflight', 'deploy'];

const jobSchema = z
  .object({
    type: z.string(),
    needs: z.array(z.string()).optional(),
    if: z.string().optional(),
    environment: z.string().optional(),
    params: z.record(z.unknown()).optional(),
  })
  .passthrough();

const workflowSchema = z.object({
  name: z.string().min(1),
  on: z.record(z.unknown()),
  concurrency: z.object({ cancel_in_progress: z.boolean(), group: z.string() }),
  jobs: z.record(jobSchema),
});

export type Workflow = z.infer<typeof workflowSchema>;

export function workflowPath(file: string): string {
  return path.join(PROJECT_ROOT, WORKFLOWS_DIR, file);
}

export function readWorkflow(file: string): Workflow {
  return workflowSchema.parse(parse(readFileSync(workflowPath(file), 'utf8')));
}

/** Every workflow file in .eas/workflows, sorted. */
export function workflowFiles(): readonly string[] {
  return readdirSync(path.join(PROJECT_ROOT, WORKFLOWS_DIR)).sort();
}
