// The owner takes a photo back (US-209, DELETE /v1/photos/{id}): its chat line goes, or it comes off
// the check-in, for everyone. A photo already gone (404 photo_not_found) is the same as deleted.
// The copy held in memory goes at once.

import { useMutation } from '@tanstack/react-query';

import { isApiError } from '../api/errors';
import { useApiClient } from '../app-state/session';
import { removePhoto } from './api';
import { sessionPhotos } from './photo-cache';

export function useRemovePhoto() {
  const client = useApiClient();
  return useMutation({
    mutationFn: async (photoId: string) => {
      try {
        await removePhoto(client, photoId);
      } catch (error) {
        if (!(isApiError(error) && error.status === 404)) throw error;
      }
      sessionPhotos().forget(photoId);
    },
  });
}
