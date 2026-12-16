// The widget note goes with the person (US-308, release KR9): Sign out, an ended session (and so
// delete all, whose gate ends the session: src/erase), and leaving a group or being removed from
// one each take the note away and redraw, so the home screen says "Open Fourteen". The shelf here
// is a memory store standing in for the App Group's defaults (an iPhone keeps the note outside the
// encrypted store); the leaving itself is the real one over a real query client.

import { describe, expect, it, vi } from 'vitest';

import { createQueryClient, createQueryPersister } from '../../api/query-client';
import { boards } from '../../boards/__tests__/fixtures';
import { clearGroupFromPhone } from '../../leaving/on-phone';
import { clearUserData, endUserSession, type ClearUserDataDeps } from '../../session/leave';
import { memoryStorage } from '../../storage/encrypted-storage';
import { today } from '../../today/__tests__/fixtures';
import { noteFrom, weekWidgetView } from '../build';
import { parseNote } from '../note';
import { createWidgetWriter, WIDGET_NOTE_KEY } from '../store';
import { WIDGET_COPY } from '../strings';

const READ_AT = new Date(2027, 0, 17, 18, 4).getTime();
const SAME_DAY = new Date(2027, 0, 17, 20, 0);

/** A phone with a note left: the App Group stand-in, its writer, and the redraws counted. */
function phoneWithNote() {
  const group = memoryStorage();
  const redraws = vi.fn();
  const writer = createWidgetWriter({
    put: (json) => {
      group.setItem(WIDGET_NOTE_KEY, json);
      redraws();
    },
    clear: () => {
      group.removeItem(WIDGET_NOTE_KEY);
      redraws();
    },
  });
  writer.write(
    noteFrom({
      today: today(),
      boards: boards(),
      groupName: 'January, lads',
      look: 'classic',
      readAt: READ_AT,
    }),
  );
  const shown = () => weekWidgetView(parseNote(group.getItem(WIDGET_NOTE_KEY)), SAME_DAY);
  return { writer, redraws, shown };
}

function leaveDeps(clearWidgets: () => void, signOutFails = false): ClearUserDataDeps {
  const storage = memoryStorage();
  return {
    queryClient: createQueryClient(),
    persister: createQueryPersister(storage),
    provider: {
      signOut: async () => {
        if (signOutFails) throw new Error('offline');
      },
    },
    storage: () => storage,
    storagePersistent: () => true,
    keys: { keys: async () => [], remove: async () => undefined },
    clearWidgets,
  };
}

describe('the widgets after the person leaves', () => {
  it('Sign out: the note goes and the widgets redraw as “Open Fourteen”', async () => {
    const phone = phoneWithNote();
    expect(phone.shown()).toMatchObject({ kind: 'week', group: 'January, lads' });
    await clearUserData(leaveDeps(phone.writer.clear));
    expect(phone.shown()).toEqual({
      kind: 'open',
      line: WIDGET_COPY.openApp,
      a11y: WIDGET_COPY.openA11y,
    });
    expect(phone.redraws).toHaveBeenCalledTimes(2);
  });

  it('an ended session and delete all (the same path): gone even when Clerk cannot sign out', async () => {
    const phone = phoneWithNote();
    await endUserSession(leaveDeps(phone.writer.clear, true));
    expect(phone.shown().kind).toBe('open');
  });

  it('a Sign out Clerk refused leaves the person signed in, and their widget too', async () => {
    const phone = phoneWithNote();
    await expect(clearUserData(leaveDeps(phone.writer.clear, true))).rejects.toThrow('offline');
    expect(phone.shown().kind).toBe('week');
  });

  it('leaving a group, or being removed: the group’s week leaves the home screen', async () => {
    const phone = phoneWithNote();
    const failed = await clearGroupFromPhone({
      queryClient: createQueryClient(),
      storage: () => memoryStorage(),
      cancelReminder: async () => undefined,
      clearWidget: phone.writer.clear,
    });
    expect(failed).toBe(0);
    expect(phone.shown().kind).toBe('open');
  });
});
