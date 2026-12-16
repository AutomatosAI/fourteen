// Writes targets/widget/Generated.swift from the app's sources (scripts/widget-theme/swift.ts).
// Run after a change to the looks, the widgets' words, names or note:
//   npx tsx scripts/generate-widget-theme.ts

import { writeFileSync } from 'node:fs';
import path from 'node:path';

import { GENERATED_SWIFT_PATH, widgetThemeSwift } from './widget-theme/swift';

writeFileSync(path.join(__dirname, '..', GENERATED_SWIFT_PATH), widgetThemeSwift());
process.stdout.write(`wrote ${GENERATED_SWIFT_PATH}\n`);
