// The upload audit's list (upload-audit.test.ts, R09): every product file on a photo's way out,
// and exactly the markers (support/uploads.ts) each is allowed, with its reason. A file that shows
// a marker it is not given fails the audit; one that no longer shows its markers fails it too.

import { frozen } from './types';

export type UploadPath = Readonly<{ file: string; markers: readonly string[]; reason: string }>;

/** Every product file on a photo's way out, and exactly the markers each is allowed. */
export const UPLOAD_PATHS: readonly UploadPath[] = frozen([
  {
    file: 'src/api/client.ts',
    markers: ['form-data'],
    reason:
      "the client's multipart helper, kept from the template: encodeBody passes a FormData through untouched; it builds none, and nothing in Fourteen builds one yet",
  },
  {
    file: 'src/api/transport-types.ts',
    markers: ['form-data'],
    reason: 'types a request body as a JSON string or a FormData',
  },
]);
