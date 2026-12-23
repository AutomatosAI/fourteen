// What the tests of the kept Wrist are told by a made-up iPhone, as the texts that would cross. Every
// text goes through the same reading as a real one: one the iPhone could not send fails the test.

import Foundation

@testable import FourteenCore

enum MadeUp {
  static let lisbon = TimeZone(identifier: "Europe/Lisbon")!
  /** Monday 1 February 2027, 18:05 in Lisbon. */
  static let now: Moment = 1_801_505_100_000
  static let today = "2027-02-01"
  static let minute: Moment = 60_000
  static let hour: Moment = 60 * minute
  static let day: Moment = 24 * hour

  static let tom = "mark-of-tom-00000001"
  static let ana = "mark-of-ana-00000001"
  static let run = "run-0000000000000001"
  static let otherRun = "run-0000000000000002"
  static let legs = "workout-000000000legs"
  static let arms = "workout-000000000arms"

  /** Squats (reps), rest 30, plank 40 s, rest 20, lunges (reps). */
  static let made = WorkoutBody(
    itemId: "app-x", type: .strength, writer: .trainer, programme: nil, workout: workout)
  static let workout = Workout(
    kind: .workout, title: "Squats, plank, lunges", minutes: 20, kit: [],
    parts: [
      WorkoutPart(
        part: .main, rounds: 1,
        moves: [
          Move(name: "Squats", reps: 10, seconds: nil, rest: 30, note: nil),
          Move(name: "Plank", reps: nil, seconds: 40, rest: 20, note: nil),
          Move(name: "Lunges", reps: 8, seconds: nil, rest: 0, note: nil),
        ])
    ])

  static func note(
    day: String = MadeUp.today, askDry: String? = MadeUp.today,
    workouts: [String] = [MadeUp.legs, MadeUp.arms], handled: [String] = []
  ) -> NoteBody {
    NoteBody(
      day: day, look: "night-match", group: NoteBody.Group(id: "g-1", name: "The lads"),
      week: NoteBody.Week(score: 10, outOf: 14),
      sessions: NoteBody.Sessions(done: 3, target: 4), trainedToday: 3, askDry: askDry,
      voice: false,
      table: [NoteBody.TableRow(place: 1, initial: "T", score: 10, you: true, crown: true)],
      workouts: workouts.enumerated().map {
        NoteBody.ShelfRow(id: $0.element, as: $0.offset == 0 ? .next : .book)
      },
      handled: handled)
  }

  /** One text from the iPhone, each with an id of its own unless it is named. */
  static func text(
    _ body: LinkBody, mark: String? = MadeUp.tom, at: Moment = MadeUp.now, id: String? = nil
  ) throws -> String {
    let id = id ?? "id-\(UUID().uuidString)"
    let message = LinkMessage(id: id, mark: mark, at: at, body: body)
    guard let text = message.text(from: .phone) else {
      throw Contract.Missing(name: "a text the iPhone may send")
    }
    return text
  }

  static func state(
    _ player: Player, run: String = MadeUp.run, turn: Int = 1, rev: Int = 0,
    writer: WorkoutWriter? = .trainer
  ) -> LinkBody {
    .state(StateBody(run: run, turn: turn, rev: rev, writer: writer, player: player))
  }

  static func player(at start: Moment = MadeUp.now) -> Player { .starting(made, at: start) }

  /** Tom's watch on an ordinary evening: the note, and both its workouts. */
  static func wrist(_ note: NoteBody = MadeUp.note()) throws -> Wrist {
    let noted = Wrist.nobody.hearing(context: [try text(.note(note))], at: now, in: lisbon).wrist
    return try [legs, arms].reduce(noted) { wrist, id in
      wrist.hearing(try text(.workout(made), id: id), at: now, in: lisbon).wrist
    }
  }

  /** The same, with a workout started on it. */
  static func training() throws -> Wrist {
    guard let begun = try wrist().starting(legs, run: run, at: now, in: lisbon) else {
      throw Contract.Missing(name: "a workout to start")
    }
    return begun.wrist
  }

  /** The same, with a workout the iPhone has. */
  static func following() throws -> Wrist {
    try wrist().hearing(try text(state(player())), at: now, in: lisbon).wrist
  }
}

extension Tapped {
  var heard: Heard? {
    if case .applied(let heard) = self { return heard }
    return nil
  }
}

extension Showing {
  var pages: WristPages? {
    if case .pages(let pages) = self { return pages }
    return nil
  }

  var screen: WorkoutScreen? {
    if case .workout(let screen) = self { return screen }
    return nil
  }
}
