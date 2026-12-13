// The session shell's tunables (D-NO-HARDCODE): the reinstall check's marker (install-marker.ts).
// The template's role re-read intervals went with the workspace bootstrap.

/**
 * The reinstall wipe's marker (install-marker.ts): its own small MMKV file, deleted with the app.
 * Not the encrypted store: that one's key is a keychain item every wipe deletes, so a marker kept
 * there would be lost with it and the next launch would wipe again.
 */
export const INSTALL_MARKER_STORE_ID = 'fourteen.install';
export const INSTALL_MARKER_KEY = 'install-marker.v1';
export const INSTALL_MARKER_VALUE = 'checked';
