// An invite link from outside (/invite/{code}, written by src/navigation/outside-links.ts): the code
// is kept for Join. The screen only wires; it is src/group/InviteLinkScreen.tsx.
import { useLocalSearchParams } from 'expo-router';

import { codeParam } from '../../src/group/params';
import { InviteLinkScreen } from '../../src/group/InviteLinkScreen';

export default function InviteLink() {
  const code = codeParam(useLocalSearchParams());
  return <InviteLinkScreen code={code} />;
}
