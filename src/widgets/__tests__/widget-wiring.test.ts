// The widgets wired (US-308): app.json's Android widgets and the iPhone's extension carry the
// names, words and App Group src/widgets holds; only Android files touch the Android widget
// library (its module throws on an iPhone) and only the iPhone's port the App Group's; nothing in
// src/widgets reaches the network or logs a note; and the app's entry registers the widgets' task.

import { readdirSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';

import { describe, expect, it } from 'vitest';

import { expo, pluginOptions, type PluginEntry } from '../../config/__tests__/app-json';
import { PINT_WIDGET, WEEK_WIDGET, WIDGET_NAMES } from '../names';
import { WIDGET_APP_GROUP } from '../store';
import { WIDGET_COPY } from '../strings';

const ROOT = path.resolve(__dirname, '..', '..', '..');
const read = (file: string) => readFileSync(path.join(ROOT, file), 'utf8');
const requireFromRoot = createRequire(path.join(ROOT, 'package.json'));

/** Every source file of the app (src/ and app/), relative to the root. */
function sources(dir: string): string[] {
  return readdirSync(path.join(ROOT, dir), { withFileTypes: true }).flatMap((entry) => {
    const relative = path.join(dir, entry.name);
    if (entry.isDirectory()) return entry.name === '__tests__' ? [] : sources(relative);
    return /\.tsx?$/.test(entry.name) ? [relative] : [];
  });
}
const APP_SOURCES = [...sources('src'), ...sources('app'), 'index.ts'];
const importers = (module: string) =>
  APP_SOURCES.filter((file) => read(file).includes(`from '${module}'`)).sort();

type AndroidWidget = { name: string; label: string; description: string };

describe('app.json', () => {
  const android = pluginOptions(
    expo.plugins as readonly PluginEntry[],
    'react-native-android-widget',
  ) as {
    widgets: AndroidWidget[];
  };

  it('names the Android widgets as the app does, with its words', () => {
    expect(android.widgets.map((widget) => widget.name)).toEqual([...WIDGET_NAMES]);
    const byName = Object.fromEntries(android.widgets.map((widget) => [widget.name, widget]));
    expect(byName[WEEK_WIDGET]).toMatchObject({
      label: WIDGET_COPY.weekName,
      description: WIDGET_COPY.weekDescription,
    });
    expect(byName[PINT_WIDGET]).toMatchObject({
      label: WIDGET_COPY.pintName,
      description: WIDGET_COPY.pintDescription,
    });
  });

  it('shares one App Group between the app and its widget extension, and nothing else', () => {
    const entitlements = (expo.ios as { entitlements: Record<string, unknown> }).entitlements;
    expect(entitlements['com.apple.security.application-groups']).toEqual([WIDGET_APP_GROUP]);
    const target = requireFromRoot(
      path.join(ROOT, 'targets/widget/expo-target.config.js'),
    ) as () => {
      type: string;
      bundleIdentifier: string;
      deploymentTarget: string;
      entitlements: Record<string, unknown>;
    };
    expect(target()).toEqual({
      type: 'widget',
      name: 'FourteenWidgets',
      displayName: 'Fourteen',
      bundleIdentifier: `${expo.ios.bundleIdentifier}.widget`,
      deploymentTarget: '17.0',
      entitlements: { 'com.apple.security.application-groups': [WIDGET_APP_GROUP] },
    });
  });
});

describe('what may import what', () => {
  it('only Android files import the Android widget library', () => {
    const files = importers('react-native-android-widget');
    expect(files.length).toBeGreaterThan(0);
    for (const file of files) expect(file).toMatch(/\.android\.tsx?$/);
  });

  it('only the iPhone’s port writes the App Group', () => {
    expect(importers('@bacons/apple-targets')).toEqual(['src/widgets/shelf.ts']);
  });

  it('src/widgets makes no call and logs no note: no client, no fetch, the class only (the cache read by its keys)', () => {
    for (const file of sources('src/widgets')) {
      const text = read(file);
      // the query keys and what reads the cache by them; never the client or a request
      expect(text, file).not.toMatch(
        /useApiClient|from '\.\.\/api\/(?!(?:query-keys|use-cached)')|fetch\(|console\./,
      );
      for (const call of text.match(/logger\.\w+\([^;]*\)/g) ?? []) {
        expect(call, file).toMatch(/classOf\(error\)\)$/);
      }
    }
  });

  it('the entry registers the widgets’ task after expo-router’s, and package.json points at it', () => {
    expect((JSON.parse(read('package.json')) as { main: string }).main).toBe('index.ts');
    const entry = read('index.ts');
    expect(entry.indexOf("import 'expo-router/entry'")).toBeGreaterThanOrEqual(0);
    expect(entry).toContain('registerWidgets();');
  });

  it('every place that clears the person or the group clears the widgets too', () => {
    expect(read('src/session/use-leave.ts')).toContain('clearWidgets: appWidgets.clear');
    // with several groups (PRD-003 US-301) a group left clears the note when it is that group's
    expect(read('src/leaving/use-leaving.ts')).toContain('clearWidget: () => clearWidgetFor(');
    expect(read('src/leaving/use-no-longer-in.ts')).toContain('clearWidget: () => clearWidgetFor(');
    expect(read('src/widgets/use-widget-note.ts')).toContain('appWidgets.clear();');
  });
});
