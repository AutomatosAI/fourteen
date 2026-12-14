// Settings → Blocked people (routes.blocked: /me/settings/blocked, src/navigation/routes.ts).
// The screen only wires; it is src/blocks/BlockedScreen.tsx.
import { BlockedScreen } from '../../../../../src/blocks/BlockedScreen';

export default function Blocked() {
  return <BlockedScreen />;
}
