// Apple Health and the watch's workout session, as the rest of the app knows them (PRD-009 US-908): a
// protocol, so the screens and the tests need no HealthKit. Workout/HealthKitDoor.swift is the real one,
// MadeUpHealth.swift the made-up one. The player decides everything about a workout. This only keeps
// the watch awake, reads the heart and saves.

import Foundation

/** Whether the watch may save to Apple Health. Apple says so of saving; of reading a heart rate it never
    does, and a refusal there is a heart rate that never comes. */
enum HealthLeave: Equatable {
  case notAsked, given, refused
}

/** The heart rate, for the screen and for nothing else. It has no way to be kept or sent: it is not
    Codable, and src/health/__tests__/watch-heart.test.ts holds it to that. */
struct HeartReading: Equatable {
  let beats: Int
  let at: Moment

  /** An older one is not shown: the watch may be loose, or off the wrist. */
  static let freshMs: Moment = 30_000

  func isFresh(at now: Moment) -> Bool { now - at < HeartReading.freshMs }
}

/** What the watch puts in Apple Health at the end: when it ended, and what the player says it was. */
struct WorkoutRecord: Equatable {
  let endedAt: Moment
  /** Pauses left out, as the watch's own screen says it and the iPhone's check-in will. */
  let minutes: Int
  let type: CheckInType
}

/** A session the system kept through the end of the app. */
struct RecoveredSession: Equatable {
  /** What it is recording from; nil when nothing was being recorded. */
  let recordingFrom: Moment?
  let isPaused: Bool
}

enum HealthEvent: Equatable {
  case heart(HeartReading)
  case lost(SessionLoss)
}

/** Why the system ended a session nobody here ended. */
enum SessionLoss: Equatable {
  /** Apple Watch runs one workout session at a time: another app has started one. */
  case anotherApp
  case failed
}

@MainActor
protocol HealthDoor: AnyObject {
  /** Called as things happen, on the main actor. */
  var heard: (@MainActor (HealthEvent) -> Void)? { get set }

  var leave: HealthLeave { get }
  /** The system's own page. What was answered; `notAsked` when it could not be shown. */
  func ask() async -> HealthLeave

  /** Opens the one session. True once it runs. */
  func open(_ activity: WorkoutActivity) async -> Bool
  /** Begins what will be saved, and the heart rate. `start` may be a while ago. */
  func record(from start: Moment) async -> Bool
  func pause()
  func resume()
  /** Ends the session and saves the workout. True once Apple Health has it. */
  func save(_ record: WorkoutRecord) async -> Bool
  /** Ends the session, and nothing of it is kept. */
  func drop()
  /** The session that was going when the app was ended by the system; nil when there is none. */
  func recover() async -> RecoveredSession?
}

/** The clock, and the one wait there is, handed in so a test can move it. */
@MainActor
protocol WatchClock: AnyObject {
  func now() -> Moment
  /** Where the watch is: a workout paused on a day that is over is put away. */
  var zone: TimeZone { get }
  /** Comes back once `now()` has reached the moment; throws when the wait was called off. */
  func wait(until moment: Moment) async throws
}
