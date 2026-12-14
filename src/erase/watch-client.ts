// The one client, watched for a delete-all begun elsewhere: any route that answers 409
// erase_in_progress (another phone started it, at any time) tells the watcher, and the error
// passes on to its caller untouched. Nothing else changes. The signed-in gate wraps the session's
// client with it (src/app-state/AppGate.tsx), so the app shows "Deleting your data". Pure.

import type { ApiClient } from '../api/client';
import { isEraseInProgress } from '../api/errors';

export function watchErasing(client: ApiClient, onErasing: () => void): ApiClient {
  const watched = async <T>(call: Promise<T>): Promise<T> => {
    try {
      return await call;
    } catch (error) {
      if (isEraseInProgress(error)) onErasing();
      throw error;
    }
  };
  return Object.freeze({
    server: client.server,
    request: ((...args: Parameters<ApiClient['request']>) =>
      watched(client.request(...args))) as ApiClient['request'],
    stream: (...args: Parameters<ApiClient['stream']>) => watched(client.stream(...args)),
    binary: (...args: Parameters<ApiClient['binary']>) => watched(client.binary(...args)),
  });
}
