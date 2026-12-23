// The heart rate on the watch is for the screen only (PRD-009 US-908 and section 9): never kept, logged
// or sent, the iPhone's app included. Read from the watch's Swift: the one file that reads it, the few
// that may hold it, and that none of them can write, log or send anything of it. What crosses to the
// iPhone is src/watch/__tests__/messages-fields.test.ts's, field by field.

import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';

import { describe, expect, it } from 'vitest';

const WATCH = path.join(__dirname, '../../../targets/watch');
const FACE = path.join(__dirname, '../../../targets/watch-widgets');

type Source = Readonly<{ file: string; code: string }>;

/** Every Swift file that ships, with its comments and its words taken out. */
function sources(root: string): readonly Source[] {
  return readdirSync(root, { recursive: true, encoding: 'utf8' })
    .map((file) => file.split(path.sep).join('/'))
    .filter((file) => file.endsWith('.swift') && !file.startsWith('Core/Tests/'))
    .map((file) => ({
      file,
      code: readFileSync(path.join(root, file), 'utf8')
        .replace(/\/\*[\s\S]*?\*\//g, '')
        .replace(/\/\/.*$/gm, ''),
    }));
}

const watch = sources(WATCH);
const naming = (what: RegExp) =>
  watch
    .filter(({ code }) => what.test(code))
    .map(({ file }) => file)
    .sort();

const HOLDS = /HeartReading|heartRate/;
const KEEPS_OR_SENDS =
  /UserDefaults|FileManager|\.write\(|Codable|Encod|Logger|os_log|NSLog|\bprint\(|WCSession|transferUserInfo|sendMessage|updateApplicationContext|URLSession|LinkBody|KeptFact|WidgetCenter/;

describe('the heart rate on the watch', () => {
  it('is read from HealthKit in one file, the only one that has HealthKit’s store', () => {
    expect(naming(/heartRate/)).toEqual(['Workout/HealthKitDoor.swift']);
    expect(naming(/HKHealthStore/)).toEqual(['Workout/HealthKitDoor.swift']);
  });

  it('is held by the door and the session alone', () => {
    expect(naming(HOLDS)).toEqual([
      'Core/Sources/FourteenCore/HealthDoor.swift',
      'Core/Sources/FourteenCore/SessionKeeper.swift',
      'Workout/HealthKitDoor.swift',
    ]);
  });

  it('no file that holds it can write, log or send', () => {
    for (const { file, code } of watch.filter((one) => HOLDS.test(one.code))) {
      expect(code, file).not.toMatch(KEEPS_OR_SENDS);
    }
  });

  it('a screen may ask for it, and one that does keeps and sends nothing', () => {
    for (const { file, code } of watch.filter((one) => /\.heart\(at:/.test(one.code))) {
      expect(code, file).not.toMatch(KEEPS_OR_SENDS);
    }
  });

  it('asks Apple Health to save workouts and to read the heart rate, and nothing else', () => {
    const door = watch.find((one) => one.file === 'Workout/HealthKitDoor.swift')?.code ?? '';
    expect(door.match(/requestAuthorization/g)).toHaveLength(1);
    expect(door).toMatch(
      /toShare: \[HKQuantityType\.workoutType\(\)\], read: \[HealthKitDoor\.heartRate\]/,
    );
    expect(door).not.toMatch(/HKQuantityType\(\.(?!heartRate)|HKCategoryType|HKSampleQuery/);
  });

  it('never reaches the watch face', () => {
    for (const { file, code } of sources(FACE))
      expect(code, file).not.toMatch(/HealthKit|[hH]eart/);
  });
});
