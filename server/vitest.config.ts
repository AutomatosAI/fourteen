import { defineConfig } from 'vitest/config';

// The server's tests run in node, with Clerk faked at its seam (a verifier with no network) and
// the database on an in-process Postgres (PGlite): no socket is opened and no server is started.
// Two forks at most, so the checks share a laptop with other work.
export default defineConfig({
  test: {
    include: ['src/**/__tests__/**/*.test.ts'],
    environment: 'node',
    pool: 'forks',
    poolOptions: { forks: { maxForks: 2, minForks: 1 } },
    testTimeout: 30_000,
    hookTimeout: 60_000,
    coverage: {
      provider: 'v8',
      include: ['src/**/*.ts'],
      exclude: ['src/**/__tests__/**', 'src/main.ts', 'src/migrate.ts', 'src/migrate-cli.ts', 'src/erase-cli.ts', 'src/usage-cli.ts', 'src/people/db.ts'],
      thresholds: { lines: 80, functions: 80, branches: 70, statements: 80 },
      reporter: ['text'],
    },
  },
});
