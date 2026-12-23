// Under something a second device does not have (PRD-009 section 7): "On this iPad only", so an
// iPad that starts with none says why. A phone shows nothing: its words are the ones it had.

import { Text } from '../ui';
import { deviceWord } from './device';
import { LAYOUT_COPY } from './strings';

export function HereOnly() {
  if (deviceWord() === 'phone') return null;
  return (
    <Text level={5} tone="muted">
      {LAYOUT_COPY.hereOnly}
    </Text>
  );
}
