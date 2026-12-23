// A workout as the player walks it, the same as src/workouts/steps.ts: one step at a time, each move of
// each round of each part in order, and the rest after a move as a step of its own (none after the very
// last move). Held to the phone's by src/watch/cases/player.json. Pure.

import Foundation

enum PlayerStep: Equatable {
  struct OfMove: Equatable {
    let move: Move
    let part: PartName
    let round: Int
    let rounds: Int
    /** Which move this is of the whole workout, from 1. */
    let number: Int
  }

  case move(OfMove)
  case rest(seconds: Int)

  /** How long its clock runs; nil for a move counted in reps, which waits for Done. */
  var clockSeconds: Int? {
    switch self {
    case .move(let step): return step.move.seconds
    case .rest(let seconds): return seconds
    }
  }

  var ofMove: OfMove? {
    if case .move(let step) = self { return step }
    return nil
  }
}

extension Workout {
  /** Every step, in order. Worked out once by whoever walks it: the longest has 719. */
  var steps: [PlayerStep] {
    let moves = parts.flatMap(\.walked)
    return moves.enumerated().flatMap { index, each -> [PlayerStep] in
      let step = PlayerStep.move(
        PlayerStep.OfMove(
          move: each.move, part: each.part, round: each.round, rounds: each.rounds,
          number: index + 1))
      let isLast = index == moves.count - 1
      return each.move.rest > 0 && !isLast ? [step, .rest(seconds: each.move.rest)] : [step]
    }
  }

  /** How many moves it has, rounds counted. */
  var moveCount: Int { parts.reduce(0) { $0 + $1.rounds * $1.moves.count } }
}

extension Array where Element == PlayerStep {
  /** The next move after a step, for "Next"; nil when it is the last. */
  func nextMove(after index: Int) -> PlayerStep.OfMove? {
    dropFirst(index + 1).lazy.compactMap(\.ofMove).first
  }
}

private struct WalkedMove {
  let move: Move
  let part: PartName
  let round: Int
  let rounds: Int
}

extension WorkoutPart {
  fileprivate var walked: [WalkedMove] {
    (0..<rounds).flatMap { round in
      moves.map { WalkedMove(move: $0, part: part, round: round + 1, rounds: rounds) }
    }
  }
}
