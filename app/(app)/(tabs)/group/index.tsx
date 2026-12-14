// Group (routes.group): the place's root, the group chat, opened by hand or by a tap on a push
// (its params: src/chat/params.ts). The screen only wires; it is src/chat/ChatScreen.tsx.
import { useLocalSearchParams } from 'expo-router';

import { ChatScreen } from '../../../../src/chat/ChatScreen';
import { chatTapOf } from '../../../../src/chat/params';

export default function Group() {
  return <ChatScreen tap={chatTapOf(useLocalSearchParams())} />;
}
