// The guard for the iPad standard's T1, proved on snippets under the repo's real config: no file
// asks whether this is an iPad, but the one that gives the device its word (T8).
import { beforeAll, describe, expect, it } from 'vitest';

import { rules, warm, WARM_TIMEOUT } from './eslint-rules-helpers';

beforeAll(warm, WARM_TIMEOUT);

const RULE = 'no-restricted-syntax';
const ASKS = [
  "import { Platform } from 'react-native';\nexport const pad = () => Platform.OS === 'ios' && Platform.isPad;\n",
  "import { Platform } from 'react-native';\nexport const pad = () => {\n  const { isPad } = Platform as { isPad?: boolean };\n  return isPad;\n};\n",
];

describe('the room decides, never the device (T1)', () => {
  it.each(ASKS)('refuses a file that asks whether this is an iPad', async (code) => {
    for (const file of ['src/today/TodayScreen.tsx', 'src/layout/width.ts', 'app/(app)/x.tsx']) {
      expect(await rules(code, file)).toContain(RULE);
    }
  });

  it('allows the one file that gives the device its word', async () => {
    expect(await rules(ASKS[0] ?? '', 'src/layout/device.ios.ts')).not.toContain(RULE);
  });

  it('lets a file ask which system it runs on', async () => {
    const code = "import { Platform } from 'react-native';\nexport const os = () => Platform.OS;\n";
    expect(await rules(code, 'src/today/TodayScreen.tsx')).not.toContain(RULE);
  });

  it('still holds the other guards in that one file', async () => {
    const code = "export const c = { color: '#ffffff' };\n";
    expect(await rules(code, 'src/layout/device.ios.ts')).toContain(RULE);
  });
});
