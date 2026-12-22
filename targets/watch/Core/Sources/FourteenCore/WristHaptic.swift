// What the wrist feels (watch standard W5.1), as plain values: the screens and the session only play
// them. The names are WatchKit's own (WKHapticType), so playing one is a look-up. A change of state gives
// at most one, for where the workout is now, however many steps went by while nobody was looking.

import Foundation

enum WristHaptic: String, CaseIterable {
  case start, stop, directionUp, directionDown, click, success, failure, notification

  /** What a change from one player to another feels like; nil for one that is only a figure's. The
      workout is the same one (`run`) in both; with none before, it has just begun. */
  static func change(from before: Player?, to after: Player) -> WristHaptic? {
    guard let before else { return after.finishedAt == nil ? .start : nil }
    if after.finishedAt != nil { return before.finishedAt == nil ? .stop : nil }
    // it had ended here by its clock, and on the device that has it it had not
    if before.finishedAt != nil { return .start }
    if after.index != before.index {
      return after.step(in: after.workout.steps)?.ofMove == nil ? .directionDown : .directionUp
    }
    // "a wait has begun"; the standard has nothing for going on again
    return before.pausedAt == nil && after.pausedAt != nil ? .directionDown : nil
  }

  /** The same for the workout under way: another run is another workout, and one that is gone ended. */
  static func change(from before: Underway?, to after: Underway?) -> WristHaptic? {
    guard let after else { return before.map { $0.player.finishedAt == nil } == true ? .stop : nil }
    return change(from: before?.run == after.run ? before?.player : nil, to: after.player)
  }

  /** What the answer to the pint button feels like. */
  static func sent(_ result: AnswerBody.Result) -> WristHaptic { result == .done ? .success : .failure }

  /** What the answer to a Done, Skip, Pause, Resume or Finish feels like: one that was done is felt as
      the change in the state that comes with it. */
  static func acted(_ result: AnswerBody.Result) -> WristHaptic? { result == .done ? nil : .failure }
}

extension Player {
  static let countdownSeconds: Moment = 3

  /** The three light taps still to come before the running clock ends, each at its own second. None at
      the moment a clock begins: that has a tap of its own. */
  func clicks(after now: Moment) -> [Moment] {
    guard pausedAt == nil, let clock, let end = clockEnds(in: workout.steps) else { return [] }
    return (1...Player.countdownSeconds).reversed().map { end - $0 * 1_000 }
      .filter { $0 > now && $0 > clock }
  }

  /** The next moment something happens by itself: a light tap, or the step's end. One timer set for it
      is all a workout needs with the wrist down. nil while it waits for the person. */
  func nextMoment(after now: Moment) -> Moment? {
    guard pausedAt == nil, let end = clockEnds(in: workout.steps) else { return nil }
    return clicks(after: now).first ?? max(end, now)
  }
}
