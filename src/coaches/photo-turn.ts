// Which thread offers Add a photo (US-209): Chef's alone, and only while the server says Chef may
// read a picture (GET /v1/me capabilities.chefPhotos, off unless the server turns it on). Chef
// answers in words about what is in it; the app never works out a number from a picture. Pure.

import type { Coach } from './coaches';

export function takesPhotos(coach: Coach, chefPhotos: boolean): boolean {
  return coach === 'chef' && chefPhotos;
}
