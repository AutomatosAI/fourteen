// The workout as this watch has it (PRD-009 US-908): Core's runner over Apple Health, the watch's own
// clock and its haptics, the one object the app is made of, and what the system tells the app of a
// workout while no screen is up.

import HealthKit
import WatchKit

extension WorkoutRunner {
  static func onWatch() -> WorkoutRunner {
    WorkoutRunner(door: HealthKitDoor(), clock: RealClock(), lost: LostRunFile()) {
      WKInterfaceDevice.current().play($0.played)
    }
  }
}

extension WatchHolder {
  /** One for the app and its delegate alike: the system may tell either first. */
  static let shared = WatchHolder(link: .onWatch(), workout: .onWatch())
}

/** What the system tells the app of a workout while no screen is up. */
@MainActor
final class WorkoutAppDelegate: NSObject, WKApplicationDelegate {
  func handle(_ workoutConfiguration: HKWorkoutConfiguration) {
    WatchHolder.shared.phoneAsked(
      WorkoutActivity(
        number: workoutConfiguration.activityType.rawValue,
        isIndoors: workoutConfiguration.locationType == .indoor))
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
  var zone: TimeZone { .autoupdatingCurrent }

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
