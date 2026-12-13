// R15 as a test that keeps running in CI: every way to talk to an AI carries the AI label. The
// whole product tree, comments removed, is scanned for code that sends a person's text or speech
// to an AI; each file found must be in settings/surfaces.ts's list with exactly its markers. Fourteen
// has none yet, so the list is empty and the scan proves the tree has none either: the first
// composer added fails here until it is listed with the path its render takes to the label. The
// template's label paths, its Report this mounts and its consent sheet were Automatos Go's threads
// and went with them; they return with the first AI reply (TEMPLATE.md, product rule 10).

import { describe, expect, it } from 'vitest';

import { codeOf } from './support/code';
import { SEND_SURFACES } from './settings/surfaces';
import { SEND_HINT, SEND_MARKERS, sendMarkersIn } from './support/surfaces';
import { productFiles, readRepoFile } from './support/tree';

const products = productFiles();
const found = products
  .filter((file) => SEND_HINT.test(readRepoFile(file)))
  .map((file) => ({ file, markers: sendMarkersIn(codeOf(file)) }))
  .filter((hit) => hit.markers.length > 0);
const listed = new Map(SEND_SURFACES.map((entry) => [entry.file, entry.sends]));

describe('every way to talk to an AI is in the explicit list', () => {
  it('scans the whole product tree', () => {
    expect(products.length).toBeGreaterThan(100);
    expect(products).toContain('src/auth/screens/SignUpScreen.tsx');
  });

  it('finds no product file the list does not name, or with a marker it is not given', () => {
    const unlisted = found
      .filter(({ file, markers }) => listed.get(file)?.join() !== markers.join())
      .map(
        ({ file, markers }) =>
          `${file}: ${markers.join(', ')} (listed: ${listed.get(file)?.join(', ') ?? 'no'})`,
      );
    expect(unlisted).toEqual([]);
  });

  it('lists no file that is gone or no longer shows its markers (no stale entry)', () => {
    const shown = new Map(found.map((hit) => [hit.file, hit.markers.join()]));
    const stale = SEND_SURFACES.filter((entry) => shown.get(entry.file) !== entry.sends.join());
    expect(stale.map((entry) => entry.file)).toEqual([]);
  });

  it('gives each entry a reason and only known markers, in marker order', () => {
    const ids = SEND_MARKERS.map((marker) => marker.id);
    SEND_SURFACES.forEach((entry) => {
      expect(entry.reason.length, entry.file).toBeGreaterThan(30);
      expect(entry.sends, entry.file).toEqual(ids.filter((id) => entry.sends.includes(id)));
    });
  });
});

describe('the send markers', () => {
  it.each([
    ['composer', '<Composer role={role} onSend={onSend} />'],
    ['play-composer', '<PlayComposer value={text} onSend={send} />'],
    ['hud-core', '<HudCore turn={turn} onType={type} />'],
    ['speech', "const quick = useQuickAsk(thread, 'focused');"],
  ])('%s matches `%s`', (id, sample) => {
    expect(sendMarkersIn(sample)).toContain(id);
    expect(SEND_HINT.test(sample)).toBe(true);
  });

  it('skips the quick-ask hook’s own declaration and a component merely named alike', () => {
    expect(sendMarkersIn('export function useQuickAsk(thread) {}')).toEqual([]);
    expect(sendMarkersIn('<ComposerHint text={hint} />')).toEqual([]);
  });
});
