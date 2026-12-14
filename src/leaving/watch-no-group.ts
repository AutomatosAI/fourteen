// The one client, watched for a person who is no longer in a group (removed by the owner, or the
// group gone with its last member): any route that answers 404 no_group tells the watcher, which
// reads the person again, so the onboarding gate takes them to start or join with one line
// ("You're no longer in {group}.", use-no-longer-in.ts), never an error screen. The error passes on
// to its caller untouched. The signed-in gate wraps the session's client with it
// (src/app-state/AppGate.tsx), as it does for a delete-all begun elsewhere (src/erase). Pure.

import type { ApiClient } from '../api/client';
import { isApiError } from '../api/errors';

const NO_GROUP = 'no_group';

/** True for the server's 404 no_group: the person is in no group now. */
export function isNoGroup(error: unknown): boolean {
  return isApiError(error) && error.status === 404 && error.code === NO_GROUP;
}

export function watchNoGroup(client: ApiClient, onNoGroup: () => void): ApiClient {
  const watched = async <T>(call: Promise<T>): Promise<T> => {
    try {
      return await call;
    } catch (error) {
      if (isNoGroup(error)) onNoGroup();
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
