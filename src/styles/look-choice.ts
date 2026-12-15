// The look (Settings > Appearance): Night match, Racing green, Late licence or Classic, each light
// and dark. The phone keeps its own choice in the encrypted MMKV store beside Light / Dark / System
// (theme-choice.ts), under its own key, and starts on Night match. Pure over the KeyValueStorage
// port, so it runs in vitest; theme.tsx wires React and the app's store. A stored value that is
// missing or unknown reads as Night match; a store that fails is logged and the choice still
// applies for this launch. It is the phone's, never sent anywhere, and stays through a sign-out
// (src/session/leave.ts PHONE_CHOICES).

import { z } from 'zod';

import { logger } from '../lib/logger';
import type { KeyValueStorage } from '../storage/encrypted-storage';
import { DEFAULT_LOOK, LOOK_IDS } from './tokens/looks';
import type { LookId } from './tokens/types';

/** The MMKV key, beside the theme choice's (automatos.theme-choice). */
export const LOOK_STORAGE_KEY = 'automatos.look';

const LookSchema = z.enum(LOOK_IDS);

export function parseLook(raw: unknown): LookId {
  const parsed = LookSchema.safeParse(raw);
  return parsed.success ? parsed.data : DEFAULT_LOOK;
}

export function readLook(storage: KeyValueStorage): LookId {
  try {
    return parseLook(storage.getItem(LOOK_STORAGE_KEY));
  } catch (error) {
    logger.warn('[look] could not read the look; using Night match', error);
    return DEFAULT_LOOK;
  }
}

/** true when the look was saved; false (logged) when the store refused it. */
export function saveLook(storage: KeyValueStorage, look: LookId): boolean {
  try {
    storage.setItem(LOOK_STORAGE_KEY, look);
    return true;
  } catch (error) {
    logger.warn('[look] could not save the look; it applies until the app closes', error);
    return false;
  }
}
