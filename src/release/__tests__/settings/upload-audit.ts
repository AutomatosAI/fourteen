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
      "the client's multipart helper, kept from the template: encodeBody passes a FormData through untouched; it builds none, and nothing in Fourteen builds one (a photo goes as its own bytes, US-209)",
  },
  {
    file: 'src/api/transport-types.ts',
    markers: ['form-data'],
    reason: "types a request body as a JSON string, a FormData or a photo's bytes",
  },
  {
    file: 'src/photos/picker.ts',
    markers: ['image-source'],
    reason:
      'US-209: the one way to get a photo, the camera or the system picker (no library permission), exif: false; what it hands over goes only to prepare.ts',
  },
  {
    file: 'src/photos/prepare.ts',
    markers: ['image-manipulator', 'base64-read'],
    reason:
      'US-209: the one redraw: every photo is drawn afresh as a new JPEG (long side at most 1,600, no EXIF, no place) and its new bytes read back as base64 from the redraw, never from the photo picked; only its PreparedPhoto can be uploaded',
  },
]);
