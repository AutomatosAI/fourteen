// The button "What can I cook from this?" (PRD-004 US-415), on Recipes and in Chef's thread: drawn
// only while the server lets Chef look at a photo (GET /v1/me capabilities.chefPhotos). It opens
// CookScreen.tsx.

import Camera from 'lucide-react-native/icons/camera';
import { useRouter } from 'expo-router';

import { takesPhotos } from '../coaches/photo-turn';
import { routes } from '../navigation/routes';
import { useMe } from '../onboarding/use-me';
import { Button } from '../ui';
import { COOK_COPY } from './strings';

/** Whether the server lets Chef look at a photo now. */
export function useChefPhotos(): boolean {
  return takesPhotos('chef', useMe().data?.capabilities.chefPhotos ?? false);
}

export function CookEntry() {
  const router = useRouter();
  if (!useChefPhotos()) return null;
  return (
    <Button
      label={COOK_COPY.title}
      icon={Camera}
      variant="outline"
      onPress={() => router.push(routes.cookFromPhoto)}
      fullWidth
    />
  );
}
