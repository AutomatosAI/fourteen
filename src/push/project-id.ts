// The EAS project id an Expo push token is made for, read from the app's config
// (`expo.extra.eas.projectId`, which `eas init` writes into app.json) and from nowhere else: never a
// literal in the code. The project is not linked yet (CLAUDE.md, "No EAS link yet"), so today there
// is none, and with none the app registers nothing and says nothing to the person. Pure.

import { z } from 'zod';

const ConfigSchema = z.object({
  extra: z.object({ eas: z.object({ projectId: z.string().trim().min(1) }) }),
});

/** The project id in an app config (expo-constants' expoConfig); null when it has none. */
export function projectIdOf(config: unknown): string | null {
  const read = ConfigSchema.safeParse(config);
  return read.success ? read.data.extra.eas.projectId : null;
}
