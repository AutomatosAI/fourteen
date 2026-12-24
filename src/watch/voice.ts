// Whether the person has the voice turned on in the iPhone's player, for the note (docs/watch-link.md,
// `note`): an input of the link's own, in this one place. The watch is told it and does nothing with
// it yet: the voice is the iPhone's, while the player is on its screen.

import { useVoiceSetting } from '../voice/use-voice-setting';

export function useWatchVoice(): boolean {
  return useVoiceSetting().on;
}
