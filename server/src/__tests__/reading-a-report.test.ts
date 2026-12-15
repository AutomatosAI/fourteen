// docs/reading-a-report.md: the named contact's queries, run here as the page has them, so a change
// to the tables that breaks one fails this test. A report of a photo line reads back with its words
// as they stood and the picture, byte for byte, after the photo itself is deleted.

import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { report, timeline } from './support/actions.js';
import { harness } from './support/harness.js';
import { testDb, type TestDb } from './support/pglite-db.js';
import { joinsNow, seasonGroup, setClock } from './support/season.js';
import { bareJpeg } from '../photos/__tests__/support/jpegs.js';
import { deletePhoto, postPhotoLine, uploaded } from '../photos/__tests__/support/photo-calls.js';

const PAGE = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..', 'docs', 'reading-a-report.md');

/** The page's ```sql blocks, in order. */
function queriesOnPage(): string[] {
  const page = readFileSync(PAGE, 'utf8');
  return [...page.matchAll(/```sql\n([\s\S]*?)```/g)].map((match) => match[1] ?? '');
}

let db: TestDb;

beforeAll(async () => {
  db = await testDb();
});
afterAll(() => db.close());

describe('docs/reading-a-report.md', () => {
  it('holds the two queries: the report and its picture', () => {
    expect(queriesOnPage()).toHaveLength(2);
    for (const query of queriesOnPage()) expect(query).toContain("'<reportId>'");
  });

  it('reads a reported photo line back: the report, then its picture byte for byte, the photo gone', async () => {
    const h = await harness(db, { tuning: { writeBurst: 50 } });
    setClock(h, '2027-01-12T09:00:00Z');
    const { sam } = await seasonGroup(h);
    const bob = await joinsNow(h, sam, 'Bob');
    setClock(h, '2027-01-12T10:00:00Z');
    const photo = await uploaded(h, bob);
    expect((await postPhotoLine(h, bob, { photoId: photo.id, caption: 'Legs day' })).statusCode).toBe(201);
    const line = (await timeline(h, sam)).items.find((item) => item.type === 'photo');
    const made = await report(h, sam, { itemId: line?.id, reason: 'privacy' });
    const { reportId } = made.json<{ reportId: string }>();
    expect((await deletePhoto(h, bob, photo.id)).statusCode).toBe(204);
    const [reportQuery = '', pictureQuery = ''] = queriesOnPage().map((query) => query.replaceAll('<reportId>', reportId));
    const [row] = (await db.query(reportQuery)).rows;
    expect(row).toMatchObject({ id: reportId, target: 'event', reason: 'privacy', author_name: 'Bob', reporter_name: 'Sam', has_picture: true });
    const [picture] = (await db.query(pictureQuery)).rows as { picture: string }[];
    expect(Buffer.from(picture?.picture ?? '', 'base64').equals(bareJpeg(1600, 1200))).toBe(true);
  });
});
