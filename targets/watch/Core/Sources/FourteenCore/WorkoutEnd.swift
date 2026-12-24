// What a finished workout came to (PRD-009 US-908). Under a minute it is thrown away: not saved to
// Apple Health, and no word of it to the iPhone. Under twenty minutes it is saved and does not count for
// the week, and the watch says so. The minutes are the player's, pauses left out, as the phone's own
// finish has them (src/workouts/finish.ts, held to it by src/watch/cases/player.json).

import Foundation

enum WorkoutEnd: Equatable {
  case thrownAway
  /** Saved, and too short for the week. */
  case short(minutes: Int)
  /** Saved, and long enough to be a check-in. */
  case counts(minutes: Int)

  static let keptFromMs: Moment = 60_000
  static let minutesFewest = 20
  /** The most a check-in says; a longer one is said as this. */
  static let minutesMost = 600

  /** Whether it goes to Apple Health, and the iPhone is told. */
  var isKept: Bool { self != .thrownAway }
}

extension Player {
  /** nil until it is finished. */
  var end: WorkoutEnd? {
    guard finishedAt != nil else { return nil }
    guard takenMs >= WorkoutEnd.keptFromMs else { return .thrownAway }
    let minutes = min(WorkoutEnd.minutesMost, minutesTaken)
    return minutes < WorkoutEnd.minutesFewest ? .short(minutes: minutes) : .counts(minutes: minutes)
  }
}
