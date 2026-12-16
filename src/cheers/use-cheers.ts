// Cheering on a friend's line (PRD-002 US-207): one tap cheers, another takes it back. The tap
// shows at once; a failed call takes it back on the phone and says so. One call a line at a time:
// a tap while that line's call is out is ignored. After a call, the chat reads again so the line
// comes back with the server's count, and the kept tap is let go once that read agrees with it
// (settledTaps).

import { useEffect, useRef, useState } from 'react';

import { useGroupClient } from '../group/use-on-screen';
import { liveNow } from '../session/generation';
import { useToast } from '../ui';
import { setCheer } from './api';
import type { ChatItem } from '../chat/schemas';
import { CHEER_COPY } from './strings';
import { settledTaps } from './view';

export type CheersOnPhone = Readonly<{
  wanted: ReadonlyMap<string, boolean>;
  toggle: (eventId: string, on: boolean) => void;
}>;

function without(map: ReadonlyMap<string, boolean>, key: string): ReadonlyMap<string, boolean> {
  return new Map([...map].filter(([each]) => each !== key));
}

export function useCheers(readNow: () => void, items: readonly ChatItem[]): CheersOnPhone {
  const { client } = useGroupClient();
  const toast = useToast();
  const [wanted, setWanted] = useState<ReadonlyMap<string, boolean>>(new Map());
  const out = useRef<ReadonlySet<string>>(new Set());
  useEffect(() => setWanted((now) => settledTaps(now, items)), [items]);
  const toggle = (eventId: string, on: boolean) => {
    if (out.current.has(eventId)) return;
    out.current = new Set([...out.current, eventId]);
    setWanted((now) => new Map([...now, [eventId, on]]));
    const live = liveNow();
    void setCheer(client, eventId, on)
      .then(() => {
        if (live()) readNow();
      })
      .catch(() => {
        if (!live()) return;
        setWanted((now) => without(now, eventId));
        toast.show(CHEER_COPY.failed);
      })
      .finally(() => {
        out.current = new Set([...out.current].filter((each) => each !== eventId));
      });
  };
  return { wanted, toggle };
}
