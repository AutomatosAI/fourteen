// What the watch face may know (PRD-009 US-910): the day, the look and the week. A face is seen by whoever
// is across the table, so nothing else is left for it, and it reads nothing else. The app writes the note
// (Core's FaceNote, Link's FaceShelf) and the face reads it (watch-widgets), in two bundles that share no
// code: these hold the two to each other.

import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';

import { describe, expect, it } from 'vitest';

import { FACE_NOTE_KEY, FACE_NOTE_VERSION, FACE_START_LINK, WATCH_APP_GROUP } from '../names';

const ROOT = path.resolve(__dirname, '../../../..');
const FACE = 'targets/watch-widgets';
const code = (file: string) =>
  readFileSync(path.join(ROOT, file), 'utf8')
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/\/\/ .*$/gm, '');
const names = (text = '') => [...text.matchAll(/\b(?:let|var) (\w+): /g)].map((one) => one[1]);

describe('the watch face’s note', () => {
  const left = code('targets/watch/Core/Sources/FourteenCore/WristShowing.swift');
  const read = code(`${FACE}/FaceNote.swift`);

  it('is the day, the look and the week, and the face reads no more', () => {
    const written = /struct FaceNote: [^{]*\{([\s\S]*?)\n\}/.exec(left)?.[1];
    const taken = /struct FaceLeft: [^{]*\{[\s\S]*?\n {2}\}([\s\S]*?)static func read/.exec(read)?.[1];
    expect(names(written)).toEqual(['v', 'day', 'look', 'week']);
    expect(names(taken)).toEqual(['v', 'day', 'look', 'week']);
    expect(/static let version = (\d+)/.exec(left)?.[1]).toBe(String(FACE_NOTE_VERSION));
  });

  it('is left where the face looks for it', () => {
    const shelf = code('targets/watch/Link/LinkOnWatch.swift');
    expect(shelf).toContain(`static let group = "${WATCH_APP_GROUP}"`);
    expect(shelf).toContain(`static let key = "${FACE_NOTE_KEY}"`);
  });

  it('is all the face has: it asks nobody, keeps nothing and says nothing of a drink', () => {
    const swift = readdirSync(path.join(ROOT, FACE)).filter((file) => file.endsWith('.swift'));
    expect(swift.length).toBeGreaterThan(4);
    const all = swift.map((file) => code(`${FACE}/${file}`)).join('\n');
    expect(all).not.toMatch(/URLSession|WCSession|WatchConnectivity|CloudKit|\.set\(|FileManager/);
    expect(all).not.toMatch(/\b(dry|pint|drink|streak|initial)/i);
  });

  it('opens the app at its workouts, and starts none', () => {
    expect(FACE_START_LINK.split('://')[1]).toBe('workout');
    expect(code('targets/watch/Screens/RootScreen.swift')).toMatch(
      /onOpenURL \{ if \$0\.host\(\) == WristPage\.workout\.rawValue \{ front\.page = \.workout \} \}/,
    );
  });
});
