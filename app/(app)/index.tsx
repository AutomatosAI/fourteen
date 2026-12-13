// The signed-in root ('/'): the app opens on Today (routes.home), the first of the five tabs.
import { Redirect } from 'expo-router';

import { routes } from '../../src/navigation/routes';

export default function Home() {
  return <Redirect href={routes.home} />;
}
