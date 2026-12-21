// What the server's migrations put in the library (server/migrations/), read from their text for the
// tests: the library's items are the server's data, and the phone's own rules (its schema, its safety
// gate) hold every one of them before it is deployed. An item is written between $item$ marks, a new
// one a row on a line of its own (server/README.md, "Adding to the recipes and workouts library").

import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const MIGRATIONS = join(__dirname, '..', '..', '..', '..', 'server', 'migrations');
const SQL = readdirSync(MIGRATIONS)
  .filter((file) => file.endsWith('.sql'))
  .sort()
  .map((file) => readFileSync(join(MIGRATIONS, file), 'utf8'));

const CONTENT = /\$item\$(.*?)\$item\$/gs;
const ROW =
  /^ {2}\('([a-z0-9-]+)', '(\w+)', '(\w+)', (NULL|'\w+'), (NULL|'\w+'), (NULL|'\w+'), (NULL|'\w+'), \$item\$(.*)\$item\$\)[,;]$/gm;

const word = (sql: string | undefined): string | null =>
  sql === undefined || sql === 'NULL' ? null : sql.slice(1, -1);
const json = (text: string | undefined): unknown => JSON.parse(text ?? '');

/** Every content any migration writes, a new item's or a coach's new version of one. */
export const SEEDED_CONTENTS: readonly unknown[] = SQL.flatMap((sql) =>
  [...sql.matchAll(CONTENT)].map((match) => json(match[1])),
);

export type SeededRow = Readonly<{
  id: string;
  kind: string;
  by: string;
  course: string | null;
  kit: string | null;
  focus: string | null;
  checkIn: string | null;
  content: unknown;
}>;

/** Every row a migration adds. */
export const SEEDED_ROWS: readonly SeededRow[] = SQL.flatMap((sql) =>
  [...sql.matchAll(ROW)].map(
    ([, id = '', kind = '', by = '', course, kit, focus, checkIn, text]) => ({
      id,
      kind,
      by,
      course: word(course),
      kit: word(kit),
      focus: word(focus),
      checkIn: word(checkIn),
      content: json(text),
    }),
  ),
);
