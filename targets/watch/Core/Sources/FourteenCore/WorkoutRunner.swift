// The workout on this watch, put together (PRD-009 US-908): the session kept as the player has the
// workout, what the wrist feels, and the one timer. Whoever holds the Wrist wakes it once at the start
// of the app, tells it of the workout under way after every change, and gets two things back: the clock
// has to be read again, and a finished workout is in Apple Health or is not. It decides nothing of the
// workout itself.

import Foundation

@MainActor
final class WorkoutRunner {
  let session: SessionKeeper
  private let beat: WorkoutBeat
  /** One haptic, for what the beat knows nothing of: the answer to something asked of the iPhone. */
  let play: @MainActor (WristHaptic) -> Void

  init(
    door: HealthDoor, clock: WatchClock, lost: LostRunKeeping,
    play: @escaping @MainActor (WristHaptic) -> Void
  ) {
    session = SessionKeeper(door: door, clock: clock, lost: lost)
    beat = WorkoutBeat(clock: clock, play: play)
    self.play = play
  }

  /** Once, with the workout as it was kept and already read by the clock. */
  func wake(
    with underway: Underway?, onStepOver: @escaping @MainActor () -> Void,
    onClosed: @escaping @MainActor (_ run: String, _ saved: Bool) -> Void
  ) async {
    beat.onStepOver = onStepOver
    session.onClosed = onClosed
    beat.wake(with: underway)
    await session.wake(with: underway)
  }

  func follow(_ underway: Underway?) {
    beat.follow(underway)
    session.follow(underway)
  }
}
