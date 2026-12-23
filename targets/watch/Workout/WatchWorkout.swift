// The workout on this watch, put together (PRD-009 US-908): the session kept as the player has the
// workout, the taps on the wrist, and the one timer. Whoever holds the Wrist wakes it once at the start
// of the app, tells it of the workout under way after every change, and gets two things back: a step's
// clock has run out, and a finished workout is in Apple Health or is not. It decides nothing of the
// workout itself (Core/).

import HealthKit
import WatchKit

@MainActor
final class WatchWorkout {
  static let shared = WatchWorkout()

  let session: SessionKeeper
  private let beat: WorkoutBeat
  private let clock: WatchClock

  private init() {
    clock = RealClock()
    session = SessionKeeper(door: HealthKitDoor(), clock: clock, lost: LostRunFile())
    beat = WorkoutBeat(clock: clock) { WKInterfaceDevice.current().play($0.played) }
  }

  /** Once, before the first screen, with the workout as it was kept and already read by the clock. */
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

  func front() { session.front() }

  /** The iPhone started a workout (startWatchApp). Its kind is all that comes this way. */
  func phoneAsked(_ configuration: HKWorkoutConfiguration) {
    session.phoneAsked(
      WorkoutActivity(
        number: configuration.activityType.rawValue,
        isIndoors: configuration.locationType == .indoor))
  }
}

/** What the system tells the app of a workout while no screen is up. */
@MainActor
final class WorkoutAppDelegate: NSObject, WKApplicationDelegate {
  func handle(_ workoutConfiguration: HKWorkoutConfiguration) {
    WatchWorkout.shared.phoneAsked(workoutConfiguration)
  }

  /** The app ended in the middle of a workout and the system opened it again. What Apple has this do,
      ask HealthKit for the session, `wake` does at every start. */
  func handleActiveWorkoutRecovery() {}
}

extension WristHaptic {
  fileprivate var played: WKHapticType {
    switch self {
    case .start: return .start
    case .stop: return .stop
    case .directionUp: return .directionUp
    case .directionDown: return .directionDown
    case .click: return .click
    case .success: return .success
    case .failure: return .failure
    case .notification: return .notification
    }
  }
}

@MainActor
private final class RealClock: WatchClock {
  func now() -> Moment { Moment(date: Date()) }

  func wait(until moment: Moment) async throws {
    while case let left = moment - now(), left > 0 {
      try await Task.sleep(for: .milliseconds(left))
    }
  }
}

/** The one thing the session keeps between launches: the random name of the workout whose session
    another app took, in a file of the app's own. Nothing about the person, and gone with the workout. */
@MainActor
private final class LostRunFile: LostRunKeeping {
  private let file = URL.applicationSupportDirectory.appending(path: "workout-session-lost")

  var run: String? {
    get { try? String(contentsOf: file, encoding: .utf8) }
    set {
      guard let newValue else {
        try? FileManager.default.removeItem(at: file)
        return
      }
      try? FileManager.default.createDirectory(
        at: file.deletingLastPathComponent(), withIntermediateDirectories: true)
      try? newValue.write(to: file, atomically: true, encoding: .utf8)
    }
  }
}
