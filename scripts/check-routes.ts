// check-routes (K4, US-004c, turned round): the app calls its own product server only. It loads
// every src/**/routes.ts route table, normalises path parameters and holds each {method, path}
// under /v1/, absent from src/core/route-manifest.json (Automatos's routes at the pin, copied
// by scripts/sync-core.ts) and present in server/route-manifest.json (the routes the server says
// it serves, written by the server's build). An Automatos route, one outside /v1/, one the server
// does not list, or no server manifest at all, fails.
//
//   npx tsx scripts/check-routes.ts      (npm run check:routes)
//
// The engine is scripts/check-routes/match.ts (pure, tested in
// scripts/__tests__/check-routes.test.ts); this file reads, loads, prints and exits.
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

import {
  checkRoutes,
  collectRoutes,
  formatReport,
  isRouteTableFile,
  ROUTE_MANIFEST_PATH,
  routeManifestSchema,
  SERVER_MANIFEST_PATH,
  serverManifestSchema,
  type Collected,
  type ServerManifest,
} from './check-routes/match';
import { listFiles } from './sync-core/source';

const REPO = path.resolve(__dirname, '..');

// CLI output goes to stdout/stderr directly (eslint's no-console holds here too).
function say(stream: NodeJS.WriteStream, line: string): void {
  stream.write(`[check-routes] ${line}\n`);
}

function fail(problems: readonly string[]): never {
  for (const problem of problems) say(process.stderr, problem);
  process.exit(1);
}

async function load(file: string): Promise<Collected> {
  try {
    const exports: Record<string, unknown> = await import(
      pathToFileURL(path.join(REPO, file)).href
    );
    return collectRoutes(file, exports);
  } catch (error) {
    const why = error instanceof Error ? error.message : String(error);
    return { routes: [], problems: [`cannot load ${file}: ${why}`] };
  }
}

/** The server's own list; its absence is a failure that says so, never a pass. */
function serverManifest(): ServerManifest {
  const file = path.join(REPO, SERVER_MANIFEST_PATH);
  if (!fs.existsSync(file)) {
    fail([
      `${SERVER_MANIFEST_PATH} is missing: the server's build writes the routes it serves there`,
    ]);
  }
  return serverManifestSchema.parse(JSON.parse(fs.readFileSync(file, 'utf8')));
}

async function main(): Promise<void> {
  const text = fs.readFileSync(path.join(REPO, ROUTE_MANIFEST_PATH), 'utf8');
  const manifest = routeManifestSchema.parse(JSON.parse(text));
  const server = serverManifest();
  const files = listFiles(REPO, 'src').filter(isRouteTableFile).sort();
  if (files.length === 0) fail(['no src/**/routes.ts route table found']);
  const tables = await Promise.all(files.map(load));
  const problems = tables.flatMap((table) => table.problems);
  if (problems.length > 0) fail(problems);
  const routes = tables.flatMap((table) => table.routes);
  const { lines, ok } = formatReport(checkRoutes(routes, manifest, server));
  const against =
    `${ROUTE_MANIFEST_PATH} (${manifest.route_count} Automatos routes) and ` +
    `${SERVER_MANIFEST_PATH} (${server.length} routes)`;
  say(process.stdout, `checking ${files.join(', ')} against ${against}`);
  for (const line of lines) say(ok ? process.stdout : process.stderr, line);
  if (!ok) {
    fail(['the app calls only routes its own product server serves (TEMPLATE.md, server shape)']);
  }
}

main().catch((error: unknown) => fail([error instanceof Error ? error.message : String(error)]));
