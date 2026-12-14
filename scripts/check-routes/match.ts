// The route check's engine (K4, US-004c, turned round: the app calls its own server, server/): find the route tables,
// collect their {method, path} routes from a loaded module, and hold that the app calls its own
// product server only. Every route is under PRODUCT_PREFIX (/v1/), none is a route Automatos
// serves (its manifest at the pin), so an Automatos path can never be put in a table, and every
// one is a route the server says it serves (server/route-manifest.json, written by the server's
// own build), so the app never calls a route the server does not have. Pure:
// scripts/check-routes.ts does the reading, the loading, the printing and the exit code.
import path from 'node:path';

import { z } from 'zod';

/** Copied from automatos-ai orchestrator/reports/route-manifest.json by scripts/sync-core.ts. */
export const ROUTE_MANIFEST_PATH = 'src/core/route-manifest.json';

/** orchestrator/scripts/dump_routes.py: sorted pairs; a WebSocket or a mount has method ''. */
export const routeManifestSchema = z
  .object({
    route_count: z.number().int().nonnegative(),
    routes: z.array(z.object({ method: z.string(), path: z.string().startsWith('/') })),
  })
  .refine((manifest) => manifest.route_count === manifest.routes.length, {
    message: 'route_count does not match the number of routes listed',
  });

export type RouteManifest = z.infer<typeof routeManifestSchema>;

/** The routes Fourteen's server serves, written by the server's build (docs/api.md). */
export const SERVER_MANIFEST_PATH = 'server/route-manifest.json';

/** An array of { method, path }, `{name}` for a parameter: `GET /v1/invites/{code}`. */
export const serverManifestSchema = z.array(
  z.object({
    method: z.enum(['GET', 'POST', 'PUT', 'PATCH', 'DELETE']),
    path: z.string().startsWith('/'),
  }),
);

export type ServerManifest = z.infer<typeof serverManifestSchema>;

/** Every product server route sits under this prefix (server/: every route it serves is under /v1/). */
export const PRODUCT_PREFIX = '/v1/';

/** A route as the app's tables declare it (src/api/routes.ts Route). */
const appRouteSchema = z.object({
  method: z.enum(['GET', 'POST', 'PUT', 'PATCH', 'DELETE']),
  path: z.string().regex(/^\/[^?#\s]*$/, 'a server path starts with / and has no query or space'),
});

export type FoundRoute = z.infer<typeof appRouteSchema> & {
  /** the repo-relative routes.ts it came from */
  readonly file: string;
  /** where in the module: `routes.discovery` */
  readonly name: string;
};

export type Collected = { readonly routes: FoundRoute[]; readonly problems: string[] };

/**
 * The app's own screen paths (FND-4, K5): routes inside this app for expo-router, not server
 * paths, so they have no {method, path} to check. scripts/__tests__/check-routes.test.ts loads the
 * real file and fails if a server route is ever put there.
 */
export const APP_ROUTE_TABLE = 'src/navigation/routes.ts';

/** Every src/**\/routes.ts server table the app owns (not the web mirror, not a test fixture). */
export function isRouteTableFile(file: string): boolean {
  return (
    path.posix.basename(file) === 'routes.ts' &&
    file.startsWith('src/') &&
    file !== APP_ROUTE_TABLE &&
    !file.startsWith('src/core/web/') &&
    !file.split('/').includes('__tests__')
  );
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function looksLikeRoute(value: Record<string, unknown>): boolean {
  return 'method' in value && 'path' in value;
}

/** `ancestors` (the objects above this one) stops a cycle; a shared object is walked per name. */
function walk(
  file: string,
  name: string,
  value: unknown,
  ancestors: readonly unknown[],
): Collected {
  if (!isObject(value) || ancestors.includes(value)) return { routes: [], problems: [] };
  if (looksLikeRoute(value)) {
    const parsed = appRouteSchema.safeParse(value);
    if (parsed.success) return { routes: [{ ...parsed.data, file, name }], problems: [] };
    const why = parsed.error.issues.map((issue) => `${issue.path.join('.')}: ${issue.message}`);
    return { routes: [], problems: [`${file} ${name} is not a route (${why.join('; ')})`] };
  }
  const children = Object.entries(value).map(([key, child]) =>
    walk(file, `${name}.${key}`, child, [...ancestors, value]),
  );
  return {
    routes: children.flatMap((child) => child.routes),
    problems: children.flatMap((child) => child.problems),
  };
}

/** Every route object reachable from a loaded routes.ts module's named exports. */
export function collectRoutes(file: string, exports: Readonly<Record<string, unknown>>): Collected {
  const results = Object.entries(exports)
    .filter(([name]) => name !== 'default')
    .map(([name, value]) => walk(file, name, value, []));
  const routes = results.flatMap((result) => result.routes);
  const problems = results.flatMap((result) => result.problems);
  if (routes.length > 0 || problems.length > 0) return { routes, problems };
  return { routes, problems: [`${file} exports no route table (an object of {method, path})`] };
}

/** `{chat_id}`, `{id}` and FastAPI's `{path:path}` are all one parameter. */
export function normalisePath(routePath: string): string {
  return routePath.replace(/\{[^}]*\}/g, '{}');
}

const routeKey = (method: string, routePath: string) =>
  `${method.toUpperCase()} ${normalisePath(routePath)}`;

export type RouteBuckets = {
  /** under /v1/ and not an Automatos route: the product server's */
  readonly product: FoundRoute[];
  /** a route Automatos serves at the pin: the app must never call it */
  readonly automatos: FoundRoute[];
  /** not under /v1/: not a product server route */
  readonly outside: FoundRoute[];
};

export type RouteReport = RouteBuckets & {
  /** any route above that the server does not list in server/route-manifest.json */
  readonly unserved: FoundRoute[];
};

function bucketOf(route: FoundRoute, servedByAutomatos: boolean): keyof RouteBuckets {
  if (servedByAutomatos) return 'automatos';
  return route.path.startsWith(PRODUCT_PREFIX) ? 'product' : 'outside';
}

/**
 * Each route in its bucket, and every route the server does not list. `server` is the server's
 * manifest (server/route-manifest.json); parameters match whatever they are called.
 */
export function checkRoutes(
  routes: readonly FoundRoute[],
  manifest: Pick<RouteManifest, 'routes'>,
  server: ServerManifest,
): RouteReport {
  const automatos = new Set(manifest.routes.map((route) => routeKey(route.method, route.path)));
  const ours = new Set(server.map((route) => routeKey(route.method, route.path)));
  const empty: RouteBuckets = { product: [], automatos: [], outside: [] };
  const buckets = routes.reduce<RouteBuckets>((report, route) => {
    const bucket = bucketOf(route, automatos.has(routeKey(route.method, route.path)));
    return { ...report, [bucket]: [...report[bucket], route] };
  }, empty);
  const unserved = routes.filter((route) => !ours.has(routeKey(route.method, route.path)));
  return { ...buckets, unserved };
}

const describeRoute = (route: FoundRoute) =>
  `${route.method} ${route.path} (${route.file} ${route.name})`;

/** The lines to print, and whether the check passes. */
export function formatReport(report: RouteReport): {
  readonly lines: string[];
  readonly ok: boolean;
} {
  const total = report.product.length + report.automatos.length + report.outside.length;
  const lines = [
    `${total} routes: ${report.product.length} on the product server, ` +
      `${report.automatos.length} Automatos, ${report.outside.length} outside ${PRODUCT_PREFIX}, ` +
      `${report.unserved.length} the server does not list`,
    ...report.automatos.map(
      (r) => `an Automatos route, never called by the app: ${describeRoute(r)}`,
    ),
    ...report.outside.map((r) => `not under ${PRODUCT_PREFIX}: ${describeRoute(r)}`),
    ...report.unserved.map((r) => `not in ${SERVER_MANIFEST_PATH}: ${describeRoute(r)}`),
  ];
  const ok = [report.automatos, report.outside, report.unserved].every((list) => list.length === 0);
  return { lines, ok };
}
