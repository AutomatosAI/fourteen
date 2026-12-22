// The files the watch's workouts cross in (docs/watch-link.md, `workout`): one text each, in a folder
// of the app's own cache, named by the message's id, so no two ever share a name and one never lands on
// another at the far end. Each goes as soon as it has arrived or failed, and all of them when the
// person leaves, which is also all the iPhone can do to stop one on its way: the library has no way to
// cancel it. A failure is logged by its class. Uses expo-file-system, which `expo` installs.

import { Directory, File, Paths } from 'expo-file-system';

import { logger } from '../lib/logger';
import type { FilesPort } from './desk';

const FOLDER = 'watch-workouts';

const classOf = (error: unknown) => (error instanceof Error ? error.name : typeof error);
const folder = () => new Directory(Paths.cache, FOLDER);

function write(id: string, text: string): string | null {
  try {
    const place = folder();
    if (!place.exists) place.create({ intermediates: true, idempotent: true });
    const file = new File(place, `${id}.json`);
    if (file.exists) file.delete();
    file.create();
    file.write(text);
    return file.uri;
  } catch (error) {
    logger.warn('[watch] a workout was not written', classOf(error));
    return null;
  }
}

function drop(id: string): void {
  try {
    const file = new File(folder(), `${id}.json`);
    if (file.exists) file.delete();
  } catch (error) {
    logger.warn('[watch] a workout’s file was not deleted', classOf(error));
  }
}

function dropAll(): void {
  try {
    const place = folder();
    if (place.exists) place.delete();
  } catch (error) {
    logger.warn('[watch] the workouts’ files were not deleted', classOf(error));
  }
}

export const watchFiles: FilesPort = Object.freeze({ write, drop, dropAll });
