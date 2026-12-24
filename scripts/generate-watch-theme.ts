// Writes the watch's words, colours and dots from the app's sources (scripts/watch-theme/swift.ts).
// Run after a change to the looks, the watch's words (src/watch/look/strings.ts, or one of the phone's
// that it says too) or the dot digits:
//   npx tsx scripts/generate-watch-theme.ts

import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';

import { WATCH_FILES } from './watch-theme/swift';

for (const [file, text] of Object.entries(WATCH_FILES)) {
  const full = path.join(__dirname, '..', file);
  mkdirSync(path.dirname(full), { recursive: true });
  writeFileSync(full, text());
  process.stdout.write(`wrote ${file}\n`);
}
