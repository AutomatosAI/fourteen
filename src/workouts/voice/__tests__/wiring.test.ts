// The voice's wiring, read from its source (nothing here draws): where it is mounted, and every way
// that stops it.

import { readFileSync } from 'node:fs';
import path from 'node:path';

import { describe, expect, it } from 'vitest';

const src = (file: string) => readFileSync(path.join(__dirname, '../../..', file), 'utf8');

describe('the voice on the screens', () => {
  it('is mounted once by the player, with one speaker key in its bar', () => {
    const screen = src('workouts/PlayerScreen.tsx');
    expect(screen.match(/useWorkoutVoice\(player \?\? onWatch, room\)/g)).toHaveLength(1);
    expect(screen.match(/<VoiceButton \/>/g)).toHaveLength(1);
  });

  it('has its part in Settings', () => {
    expect(src('settings/SettingsScreen.tsx')).toContain('<VoiceSection />');
  });

  it('stops when the player is left, covered or gone, or the app is not in front', () => {
    const front = src('workouts/voice/use-in-front.ts');
    expect(front).toMatch(/return \(\) => \{\s*gone\(\);/);
    expect(front).toContain('if (state !== ACTIVE) gone();');
    const hook = src('workouts/voice/use-workout-voice.ts');
    expect(hook).toContain('useEffect(() => () => driver.off(), [driver]);');
    expect(hook).toContain('const gone = useCallback(() => driver.away(), [driver]);');
    expect(hook).toContain('return useInFront(gone, back);');
  });

  it('is off with a screen reader on and while the watch speaks', () => {
    const hook = src('workouts/voice/use-workout-voice.ts');
    expect(hook).toContain('const wanted = on && !watch && player !== null;');
    expect(src('voice/one-device.ts')).toContain('setting.on && screenReader === false');
  });

  it('leaves VoiceOver’s own telling of each step as it was', () => {
    expect(src('workouts/PlayerScreen.tsx')).toContain(
      'useAnnounce(said(step, next?.move.name ?? null), true, { occasion: player.index });',
    );
  });

  it('leaves the player’s reducer knowing nothing of it', () => {
    expect(src('workouts/player.ts')).not.toMatch(/voice|speak/i);
  });

  it('asks one thing alone whose words a workout is, as the link to the watch does', () => {
    const hook = src('workouts/voice/use-writer.ts');
    // what the link has comes first: the watch's own workout is known only there
    expect(hook).toContain('const said = wrote?.startedAt === player.startedAt ? wrote.by : null;');
    expect(hook).toContain('if (said !== null) return coachOf(said);');
    expect(hook).toContain('const by = writerOf(player, {');
    const link = src('watch/app-link.ts');
    expect(link).toContain('heldRoomBy(appQueryClient, readLink(), player)');
    expect(link).toContain('heldBookBy(appQueryClient, itemId)');
    expect(src('watch/link.ts')).toContain('writerOf(player, {');
    expect(src('watch/shelf.ts')).toContain('writerOf(player, {');
    expect(src('watch/shelf.ts')).not.toContain("? 'trainer'");
  });

  it('stops a sample when Settings or the app is left', () => {
    const settings = src('voice/settings/use-voice-settings.ts');
    expect(settings).toContain('useFocusEffect(useCallback(() => () => sample.stop(), [sample]));');
    expect(settings).toContain('if (state !== ACTIVE) sample.stop();');
  });
});
