// The end of a workout as the wrist says it (PRD-009 US-908), once and for a while: "32 minutes. That's
// today's session." It is said of a workout of either device, and what it says of Apple Health is what
// the session found. The iPhone's check-in is never waited for. Pure.

import Foundation

/** A workout that has just ended. */
struct Finishing: Equatable {
  /** Past this it is no news: an app opened later opens at Today. */
  static let shownMs: Moment = 10 * 60_000

  let run: String
  let end: WorkoutEnd
}

/** What is on the screen of it. */
enum FinishSays: Equatable {
  /** The mark, the minutes and a line under them. */
  case done(took: String, then: String)
  /** Too short for the week, or to be kept: a sentence and no mark. */
  case fact(Said)

  /** `saved` is nil while Apple Health still has it in hand. */
  init(_ end: WorkoutEnd, saved: Bool?) {
    switch end {
    case .thrownAway: self = .fact(Words.thrownAway)
    case .short(let minutes): self = .fact(Words.short(minutes))
    case .counts(let minutes):
      let then: String
      switch saved {
      case nil: then = Words.saving
      case true?: then = Words.todaysSession
      case false?: then = Words.notSaved
      }
      self = .done(took: Words.took(minutes), then: then)
    }
  }
}

extension Wrist {
  /** The workout that ended a moment ago, on this watch or on the iPhone; nil when there is none. */
  func finishing(at now: Moment, in zone: TimeZone) -> Finishing? {
    guard note != nil, let live = kept(at: now, in: zone)?.after(.tick, at: now),
      let finishedAt = live.player.finishedAt, now - finishedAt < Finishing.shownMs,
      let end = live.player.end
    else { return nil }
    return Finishing(run: live.run, end: end)
  }
}
