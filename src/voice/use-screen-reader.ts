// Whether VoiceOver or TalkBack is on, followed while a screen asks; null until the phone has said,
// which is treated as on by anything that would talk over it.

import { useEffect, useState } from 'react';
import { AccessibilityInfo } from 'react-native';

import { logger } from '../lib/logger';

export function useScreenReader(): boolean | null {
  const [on, setOn] = useState<boolean | null>(null);
  useEffect(() => {
    let here = true;
    const listening = AccessibilityInfo.addEventListener('screenReaderChanged', setOn);
    AccessibilityInfo.isScreenReaderEnabled().then(
      (enabled) => {
        if (here) setOn(enabled);
      },
      (error: unknown) => logger.warn('[voice] the screen reader could not be asked', error),
    );
    return () => {
      here = false;
      listening.remove();
    };
  }, []);
  return on;
}
