// A workout and the player's state as they cross, the same as src/book/content.ts and
// src/workouts/player.ts have them (src/watch/messages-workout.ts names each field). These are the
// types the watch's own player works on too: nothing beside them is kept in the state, `turn`, `rev`
// and `writer` included (those are StateBody's).

import Foundation

enum CheckInType: String, Codable, CaseIterable {
  case strength, run, walk, cycle, swim, hiit, yoga, sport, other
}

enum PartName: String, Codable, CaseIterable {
  case warmUp = "warm_up"
  case main
  case coolDown = "cool_down"
}

/** One move: counted in reps, or timed in seconds, never both. */
struct Move: Codable, Equatable {
  let name: String
  @Nullable var reps: Int?
  @Nullable var seconds: Int?
  let rest: Int
  @Nullable var note: String?

  var fits: Bool {
    Link.isLine(name, most: 60) && (reps == nil) != (seconds == nil)
      && (reps.map((1...100).contains) ?? true) && (seconds.map((5...1800).contains) ?? true)
      && (0...300).contains(rest) && (note.map { Link.isLine($0, most: 140) } ?? true)
  }
}

struct WorkoutPart: Codable, Equatable {
  let part: PartName
  let rounds: Int
  let moves: [Move]

  var fits: Bool {
    (1...10).contains(rounds) && (1...12).contains(moves.count) && moves.allSatisfy(\.fits)
  }
}

struct Workout: Codable, Equatable {
  enum Kind: String, Codable {
    case workout
  }

  let kind: Kind
  let title: String
  let minutes: Int
  let kit: [String]
  let parts: [WorkoutPart]

  var fits: Bool {
    Link.isLine(title, most: 60) && (5...120).contains(minutes)
      && kit.count <= 6 && kit.allSatisfy { Link.isLine($0, most: 30) }
      && partsInOrder && parts.allSatisfy(\.fits)
  }

  /** Each part at most once, in order, and the main part always there. */
  private var partsInOrder: Bool {
    let order = parts.compactMap { PartName.allCases.firstIndex(of: $0.part) }
    return zip(order, order.dropFirst()).allSatisfy(<) && parts.contains { $0.part == .main }
  }
}

/** The programme's session a workout is, and how many weeks the programme has. */
struct ProgrammeSession: Codable, Equatable {
  let id: String
  let session: Int
  let weeks: Int

  var fits: Bool {
    Link.isItemId(id) && (0...999).contains(session) && (1...99).contains(weeks)
  }
}

struct Player: Codable, Equatable {
  @Nullable var itemId: String?
  let type: CheckInType
  let workout: Workout
  let startedAt: Moment
  var touchedAt: Moment
  /** The step now; past the last once finished. */
  var index: Int
  /** When the step's clock began; nil for a move in reps. */
  @Nullable var clock: Moment?
  @Nullable var pausedAt: Moment?
  var pausedMs: Moment
  @Nullable var finishedAt: Moment?
  /** The moves skipped, by their step. */
  var skipped: [Int]
  @Nullable var programme: ProgrammeSession?

  var fits: Bool {
    Link.isItemId(itemId) && workout.fits && momentsFit && Link.isStepPlace(index)
      && skipped.count <= Link.movesMost && skipped.allSatisfy(Link.isStepPlace)
      && (programme?.fits ?? true)
  }

  private var momentsFit: Bool {
    [startedAt, touchedAt, pausedMs].allSatisfy(Link.isMoment)
      && [clock, pausedAt, finishedAt].compactMap { $0 }.allSatisfy(Link.isMoment)
  }
}
