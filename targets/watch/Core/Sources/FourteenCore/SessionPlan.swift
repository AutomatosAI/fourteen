// What the watch's workout session has to do next, for the workout under way (PRD-009 US-908). The
// player decides and the session follows: this looks at the two and names one step, and is asked again
// after it, until there is none. So the order things arrive in never matters, and a workout the iPhone
// has is saved just as this watch's own is. Pure.
//
// When things go: a workout under a minute, one put away or cleared, and one Apple Health may not have
// end with `drop`, which keeps nothing. Every other finish ends with `save`.

import Foundation

/** What Apple Watch is told a workout is: for its sensors, and for Apple Health. The numbers are
    HKWorkoutActivityType's, the iPhone's src/health/records.ts reads them back as the same type
    (src/health/__tests__/watch-types.test.ts), and "sport", which names no one sport, is "other". */
struct WorkoutActivity: Equatable {
  let number: UInt
  /** Said only of what is done on the spot. A run or a ride may be either. */
  let isIndoors: Bool

  init(number: UInt, isIndoors: Bool = false) {
    self.number = number
    self.isIndoors = isIndoors
  }

  init(_ type: CheckInType) {
    switch type {
    case .strength: self.init(number: 50, isIndoors: true)
    case .run: self.init(number: 37)
    case .walk: self.init(number: 52)
    case .cycle: self.init(number: 13)
    case .swim: self.init(number: 46)
    case .hiit: self.init(number: 63, isIndoors: true)
    case .yoga: self.init(number: 57, isIndoors: true)
    case .sport, .other: self.init(number: 3000)
    }
  }
}

/** The names of what the watch writes beside a workout in Apple Health, and all it writes: the iPhone
    reads them (WATCH_MARKS in src/health/records.ts). */
enum WorkoutMark {
  static let minutes = "com.automatos.fourteen.minutes"
  static let type = "com.automatos.fourteen.type"
}

/** The session the watch has open. */
struct OpenSession: Equatable {
  enum Recording: Equatable {
    case notYet, on
    /** Apple Health would not take it: not asked again for this workout. */
    case refused
  }

  /** The workout it is for; nil when the iPhone started it and the workout itself is still to come. */
  var run: String?
  /** It never came. */
  var isGivenUp = false
  var recording = Recording.notYet
  var isPaused = false
  /** False once the system ended it. What it recorded can still be saved. */
  var isLive = true
}

/** Everything the next step hangs on. */
struct SessionState: Equatable {
  var open: OpenSession?
  /** The workout under way as the player has it. */
  var wanted: Underway?
  var leave = HealthLeave.notAsked
  /** The iPhone asked for a session, and its workout is not here yet. */
  var asked: WorkoutActivity?
  /** No session is opened for this workout again: it could not be, or another app's took its place. */
  var barred: String?
  /** The finished workout that has been dealt with: saved once, or never to be. */
  var closed: String?
}

enum SessionStep: Equatable {
  case open(WorkoutActivity, run: String?)
  /** The session the iPhone asked for is this workout's. */
  case claim(run: String)
  case record(from: Moment)
  case pause
  case resume
  case save(WorkoutRecord)
  case drop
  /** A finish with no session to save it. */
  case close(run: String)
}

extension SessionState {
  /** The next thing to do; nil when the session is as the player has it. */
  var next: SessionStep? {
    guard let wanted else { return nextWithNone }
    if let run = open?.run, run != wanted.run { return .drop }
    return wanted.player.finishedAt == nil ? nextWhileGoing(wanted) : nextOnceOver(wanted)
  }

  /** No workout going here: one that had a session is gone, and one the iPhone asked for waits for its
      workout a while. */
  private var nextWithNone: SessionStep? {
    guard let open else { return asked.map { .open($0, run: nil) } }
    return open.run == nil && !open.isGivenUp ? nil : .drop
  }

  private func nextWhileGoing(_ wanted: Underway) -> SessionStep? {
    guard let open else {
      return barred == wanted.run ? nil : .open(WorkoutActivity(wanted.player.type), run: wanted.run)
    }
    if open.run == nil { return .claim(run: wanted.run) }
    guard open.isLive else { return nil }
    // one that ended here by its clock, was saved, and goes on after all on the iPhone is not saved twice
    let mayRecord = leave == .given && open.recording == .notYet && closed != wanted.run
    if mayRecord { return .record(from: wanted.player.startedAt) }
    let isPaused = wanted.player.pausedAt != nil
    guard isPaused != open.isPaused else { return nil }
    return isPaused ? .pause : .resume
  }

  private func nextOnceOver(_ wanted: Underway) -> SessionStep? {
    if open == nil && closed != wanted.run { return .close(run: wanted.run) }
    guard let open, open.run != nil else { return nextWithNone }
    guard open.recording == .on, let record = wanted.player.record else { return .drop }
    return .save(record)
  }
}

extension Player {
  /** What Apple Health is given of a finished workout; nil when it is thrown away, or not over. */
  var record: WorkoutRecord? {
    guard let finishedAt, let end else { return nil }
    switch end {
    case .thrownAway: return nil
    case .short(let minutes), .counts(let minutes):
      return WorkoutRecord(endedAt: finishedAt, minutes: minutes, type: type)
    }
  }
}

/** What Start asks before a workout begins on the watch, in order, each waited for. */
enum StartAsk: Equatable {
  /** One of Fourteen's is going, on either device: this would take its place. */
  case inPlaceOf(Underway)
  /** Apple Health has not been asked about: the app's own words, and then the system's page. */
  case health

  static func all(going: Underway?, leave: HealthLeave) -> [StartAsk] {
    (going.map { [.inPlaceOf($0)] } ?? []) + (leave == .notAsked ? [.health] : [])
  }
}
