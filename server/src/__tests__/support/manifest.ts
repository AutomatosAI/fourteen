// server/route-manifest.json, read and checked, and the /v1 routes the real router serves, in the
// same shape: an array of { method, path } with `{name}` for a parameter, as the app's route check
// (scripts/check-routes) reads it.

import { readFileSync } from 'node:fs';

import type express from 'express';
import { z } from 'zod';

export const MANIFEST_URL = new URL('../../../route-manifest.json', import.meta.url);

export type ManifestRoute = Readonly<{ method: string; path: string }>;

const ManifestSchema = z.array(z.strictObject({ method: z.string(), path: z.string() }));

export function readManifest(): readonly ManifestRoute[] {
  return ManifestSchema.parse(JSON.parse(readFileSync(MANIFEST_URL, 'utf8')));
}

type Layer = Readonly<{ route?: Readonly<{ path: unknown; methods: Readonly<Record<string, boolean>> }> }>;

const PARAMETER = /:([A-Za-z0-9_]+)/g;

/** Every /v1 route the app's router serves, as the manifest writes it, sorted. */
export function servedRoutes(app: express.Express): ManifestRoute[] {
  const stack = (app.router as unknown as { stack: readonly Layer[] }).stack;
  return stack
    .flatMap((layer) => {
      const route = layer.route;
      if (route === undefined || typeof route.path !== 'string' || !route.path.startsWith('/v1/')) return [];
      const path = route.path.replace(PARAMETER, '{$1}');
      return Object.keys(route.methods).map((method) => ({ method: method.toUpperCase(), path }));
    })
    .sort(byRoute);
}

export function byRoute(a: ManifestRoute, b: ManifestRoute): number {
  return a.path === b.path ? a.method.localeCompare(b.method) : a.path.localeCompare(b.path);
}

/** A manifest path with every parameter filled in. */
export function filled(path: string, value: string): string {
  return path.replace(/\{[A-Za-z0-9_]+\}/g, value);
}
