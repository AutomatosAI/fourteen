// The link's edges, held in the source: one file imports the library, and only the iPhone's; one Swift
// file holds Apple's session; nothing but the port reads or writes a message's text; the link is opened
// at the app's entry and closed in the one leave path; Android's end does nothing. And what is logged
// of a message is its kind alone.

import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { PROJECT_ROOT } from '../../config/__tests__/app-json';
import { watchWire } from '../native.android';
import { createPort } from '../port';
import { NO_WIRE } from '../wire';
import { fakeWire } from './fake-wire';
import { watchKit } from './kit';

const read = (file: string) => readFileSync(path.join(PROJECT_ROOT, file), 'utf8');
function files(dir: string, ending: RegExp): string[] {
  return readdirSync(path.join(PROJECT_ROOT, dir), { withFileTypes: true }).flatMap((entry) => {
    const relative = `${dir}/${entry.name}`;
    if (entry.isDirectory()) {
      return ['__tests__', 'Tests'].includes(entry.name) ? [] : files(relative, ending);
    }
    return ending.test(entry.name) ? [relative] : [];
  });
}
const APP = [...files('src', /\.tsx?$/), ...files('app', /\.tsx?$/), 'index.ts'];
const having = (among: readonly string[], text: string | RegExp) =>
  among.filter((file) =>
    typeof text === 'string' ? read(file).includes(text) : text.test(read(file)),
  );
/** The Swift with its comments out. */
const code = (file: string) =>
  read(file)
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/\/\/.*$/gm, '');

describe('the edges', () => {
  it('one file of the app imports the library, and Android’s imports nothing', () => {
    expect(having(APP, /from 'react-native-watch-connectivity'/)).toEqual(['src/watch/native.ts']);
    expect(read('src/watch/native.android.ts').match(/from '.*'/g)).toEqual(["from './wire'"]);
    expect(watchWire()).toBe(NO_WIRE);
  });

  it('one Swift file holds Apple’s session', () => {
    const swift = files('targets', /\.swift$/);
    expect(swift.filter((file) => /WatchConnectivity|WCSession/.test(code(file)))).toEqual([
      'targets/watch/Link/WatchSession.swift',
    ]);
  });

  it('on the watch, an Ask is sent by one function and queued by none', () => {
    const session = code('targets/watch/Link/WatchSession.swift');
    expect(session.match(/transferUserInfo\(/g)).toHaveLength(1);
    expect(session).not.toMatch(/transferFile|transferCurrentComplication|sendMessageData/);
    const port = code('targets/watch/Link/LinkPort.swift');
    expect(port).toContain('message.body.kind.carrier == .userInfo');
    expect(port.match(/wire\.hand\(/g)).toHaveLength(1);
  });

  it('the watch’s tests read the very files the watch app is made of', () => {
    const tested = 'targets/watch/Core/Tests/FourteenCoreTests/Link';
    const linked = readdirSync(path.join(PROJECT_ROOT, tested), { withFileTypes: true })
      .filter((entry) => entry.isSymbolicLink())
      .map((entry) => entry.name);
    expect(linked.sort()).toEqual([
      'FakeWire.swift',
      'LinkDesk.swift',
      'LinkPort.swift',
      'LinkState.swift',
      'LinkWire.swift',
      'LinkWords.swift',
      'WatchHolder.swift',
      'WristLink.swift',
    ]);
    linked.forEach((name) =>
      expect(read(`${tested}/${name}`)).toBe(read(`targets/watch/Link/${name}`)),
    );
  });

  it('only the port reads a text that came', () => {
    expect(having(APP, /\breadMessage\(/)).toEqual(['src/watch/messages.ts', 'src/watch/port.ts']);
    expect(having(APP, /\bunpack\(/)).toEqual(['src/watch/messages.ts', 'src/watch/port.ts']);
  });

  it('is opened at the entry, after the reinstall check, and cleared in the one leave path', () => {
    expect(read('index.ts')).toContain("import './src/watch/register';");
    expect(read('src/watch/register.ts')).toMatch(/installGate\.ready\(\)\.then/);
    const leave = read('src/session/leave.ts');
    expect(leave.match(/leaveWatch\(how\)/g)).toHaveLength(1);
    expect(leave).toContain("await clearPersonData(deps, 'left')");
    expect(leave).toContain("await clearPersonData(deps, 'ended')");
  });
});

describe('Android, and an iPad', () => {
  it('a port that does nothing and refuses every Ask', async () => {
    const port = createPort(NO_WIRE);
    const kit = watchKit();
    expect(port.works()).toBe(false);
    expect(await port.ready()).toBe(false);
    expect(await port.contextHeard()).toEqual([]);
    expect(await port.sendFile('file:///x.json')).toBe(false);
    expect(await port.filesGoing()).toEqual([]);
    const { message } = (await import('../messages')).readMessage(
      kit.text('pint', { group: 'g' }),
      'watch',
    );
    if (message === undefined) throw new Error('no message');
    expect(await port.ask(message)).toEqual({ kind: 'away' });
  });
});

describe('what is logged', () => {
  const said: string[] = [];
  beforeEach(() => {
    said.length = 0;
    vi.spyOn(console, 'warn').mockImplementation((...args) => void said.push(args.join(' ')));
  });
  afterEach(() => vi.restoreAllMocks());

  it('of one dropped, its kind alone: from another version, too large, unknown, or not ours', () => {
    const watch = fakeWire();
    const heard = vi.fn();
    const kit = watchKit();
    createPort(watch.wire).listen({
      context: heard,
      message: vi.fn(),
      facts: vi.fn(),
      file: vi.fn(),
      changed: vi.fn(),
    });
    const good = kit.text(
      'dry',
      { day: '2027-06-17', answer: 'drink' },
      { mark: 'a-mark-nobody-may-see' },
    );
    watch.says.context([
      good.replace('"v":1', '"v":2'),
      `${good}${' '.repeat(700)}`,
      good.replace('"kind":"dry"', '"kind":"secret"'),
    ]);
    watch.says.context(['{"kind":"dry"', '{}']);
    expect(said).toEqual([
      '[watch] dropped dry',
      '[watch] dropped dry',
      '[watch] dropped unknown',
      '[watch] dropped unknown',
      '[watch] dropped unknown',
    ]);
  });

  it('of one not sent, its kind alone', async () => {
    const watch = fakeWire();
    const port = createPort(watch.wire);
    const { makeMessage } = await import('../messages');
    const note = makeMessage('clear', { id: 'short', mark: null, at: 1 }, {});
    expect(await port.putContext([note])).toBe(false);
    expect(said).toEqual(['[watch] not sent, it does not fit clear']);
    expect(watch.contexts).toEqual([]);
  });
});
