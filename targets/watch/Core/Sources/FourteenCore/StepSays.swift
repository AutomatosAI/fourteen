// What a workout's step says on the wrist, beside its count (PRD-009 US-908): the title, whose words it
// is, what comes after it, and the same in one sentence for VoiceOver. The screens draw this and choose
// nothing. Pure.

import Foundation

struct StepSays: Equatable {
  /** A move's name, or "Rest". */
  let title: String
  /** A coach wrote the workout, and this is a move of it. */
  let isWrittenByAI: Bool
  /** The count: reps, or the time left. */
  let count: String
  /** Under the count of a step with a clock; a move in reps has Done there. */
  let after: Said
  /** The count and what is after it, spoken. */
  let spoken: String

  init(_ screen: WorkoutScreen, at now: Moment) {
    let move = screen.step.ofMove?.move
    let steps = screen.player.workout.steps
    let left = screen.player.secondsLeft(at: now)
    title = move?.name ?? Words.rest
    isWrittenByAI = move != nil && screen.isWrittenByAI
    count = left.map(StepSays.clock) ?? String(move?.reps ?? 0)
    after = StepSays.after(screen.player.index, in: steps)
    let amount = left.map { Words.timeLeft(time: StepSays.time($0)) } ?? Words.reps(move?.reps ?? 0)
    spoken = left == nil ? "\(amount)." : "\(amount). \(after.plain)."
  }

  /** "0:24", "30:00". */
  static func clock(_ seconds: Int) -> String {
    let rest = seconds % 60
    return "\(seconds / 60):\(rest < 10 ? "0" : "")\(rest)"
  }

  /** "24 seconds", "2 minutes 5 seconds", for a voice to say. */
  static func time(_ seconds: Int) -> String {
    let minutes = seconds / 60
    let rest = seconds % 60
    let parts = [
      minutes > 0 ? Words.minutes(minutes) : nil,
      rest > 0 || minutes == 0 ? Words.seconds(rest) : nil,
    ]
    return parts.compactMap { $0 }.joined(separator: " ")
  }

  private static func after(_ index: Int, in steps: [PlayerStep]) -> Said {
    guard steps.indices.contains(index + 1) else { return Said(.loud(Words.last)) }
    if case .rest = steps[index + 1] { return Said(.loud(Words.thenRest)) }
    guard let next = steps[index + 1].ofMove else { return Said(.loud(Words.last)) }
    if case .rest = steps[index] { return Words.next(move: next.move.name) }
    return Said(.loud(Words.then(move: next.move.name)))
  }
}

extension WorkoutScreen {
  /** The app's own workouts and a person's own are not. */
  var isWrittenByAI: Bool { writer?.isCoach == true }

  /** The step's count is a clock, and it runs. */
  var isCounting: Bool { player.clock != nil && player.pausedAt == nil }
}

extension WorkoutWriter {
  var isCoach: Bool { self != .app }
}
