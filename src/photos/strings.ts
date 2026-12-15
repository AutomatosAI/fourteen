// User-facing copy for photos (US-209): the add-a-photo sheet, the preview, the words for the
// picture, the full-screen view, the photos consent and what a refusal says. Plain, short.

export const PHOTO_COPY = Object.freeze({
  add: 'Add a photo',
  take: 'Take a photo',
  choose: 'Choose one',
  cancel: 'Cancel',
  remove: 'Remove photo',
  delete: 'Delete photo',
  deleted: 'Photo deleted.',
  deleteFailed: 'Couldn’t delete that photo. Try again.',
  close: 'Close',
  /** The person's own words for the picture: optional, read by VoiceOver. */
  altLabel: 'Describe the photo (optional)',
  altPlaceholder: 'For people who can’t see it',
  /** A picture with no words of its own: whose it is. */
  yours: 'Your photo',
  from: (name: string) => `Photo from ${name}`,
  someone: 'A photo',
  loading: 'Loading the photo',
  unavailable: 'This photo isn’t available.',
  preparing: 'Getting the photo ready…',
  /** A photo the app could not redraw (it is never sent as it came). */
  unreadable: 'That photo couldn’t be used. Try another.',
  cameraDenied: 'Fourteen can’t use the camera. You can allow it in Settings.',
  tooLarge: 'That photo is too big to send. Try another.',
  notSupported: 'That photo couldn’t be used. Try another.',
  limit: 'That’s a lot of photos for one day. Try again tomorrow.',
  /** Automatos would not take the picture for Chef (422 picture_refused). */
  chefRefused: 'Chef couldn’t use that picture. Try another, or ask in words.',
  sent: 'Photo added.',
  /** Today: the picked photo goes on today's check-in. */
  attach: 'Add to check-in',
  /** Today: the photo comes off today's check-in. */
  takeOff: 'Remove photo',
  takenOff: 'Photo removed.',
  takeOffFailed: 'Couldn’t remove that photo. Try again.',
});

/** The short ask before the first photo, for a person who agreed to the wording before photos. */
export const PHOTO_CONSENT_COPY = Object.freeze({
  title: 'Something new: photos',
  intro: 'You agreed to what goes where. Photos add these lines:',
  agree: 'Agree and add a photo',
  notNow: 'Not now',
  agreeing: 'Recording your answer…',
});

/** Deleting the person's own photo: it goes for everyone who could see it. */
export const DELETE_PHOTO_COPY = Object.freeze({
  title: 'Delete this photo?',
  body: 'It goes from the group, and from our servers. If someone reported it, a copy stays with the report for up to 90 days.',
  confirm: 'Delete photo',
  cancel: 'Cancel',
});
