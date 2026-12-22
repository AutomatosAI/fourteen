// Writes player.json, the cases the watch's Swift is held to (player-cases.ts). Run after a change to
// the player or to the cases:
//   npx tsx src/watch/cases/write.ts

import { writeFileSync } from 'node:fs';
import path from 'node:path';

import { playerCasesText } from './player-cases';

const FILE = path.join(__dirname, 'player.json');

writeFileSync(FILE, playerCasesText());
process.stdout.write('wrote src/watch/cases/player.json\n');
