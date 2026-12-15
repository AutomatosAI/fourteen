// Where a photo comes from (US-209): the camera, or the system's own picker. The picker needs no
// library permission (iOS's PHPicker, Android's photo picker): the person hands over one photo and
// the app sees nothing else. The camera asks for its permission the first time it is chosen, in
// the words app.json gives it. Neither hands back EXIF (exif: false), and what they hand back is
// never sent as it is: prepare.ts redraws it first. This is the only file that imports the picker
// (the upload audit holds it).

import {
  launchCameraAsync,
  launchImageLibraryAsync,
  requestCameraPermissionsAsync,
  type ImagePickerOptions,
  type ImagePickerResult,
} from 'expo-image-picker';

/** What a picker handed over: a file on the phone and its size. */
export type Picked = Readonly<{ uri: string; width: number; height: number }>;

export type PickSource = 'camera' | 'library';

export type PickOutcome =
  | Readonly<{ kind: 'picked'; photo: Picked }>
  | Readonly<{ kind: 'cancelled' }>
  /** The camera's permission was refused: the words say where to change it. */
  | Readonly<{ kind: 'denied' }>;

const OPTIONS: ImagePickerOptions = Object.freeze({
  mediaTypes: 'images',
  allowsEditing: false,
  allowsMultipleSelection: false,
  exif: false,
  quality: 1,
});

function outcomeOf(result: ImagePickerResult): PickOutcome {
  const asset = result.canceled ? undefined : result.assets[0];
  if (asset === undefined) return { kind: 'cancelled' };
  return { kind: 'picked', photo: { uri: asset.uri, width: asset.width, height: asset.height } };
}

/** One photo from the camera (asking for it first) or from the system's picker. */
export async function pickPhoto(source: PickSource): Promise<PickOutcome> {
  if (source === 'library') return outcomeOf(await launchImageLibraryAsync(OPTIONS));
  const permission = await requestCameraPermissionsAsync();
  if (!permission.granted) return { kind: 'denied' };
  return outcomeOf(await launchCameraAsync(OPTIONS));
}
