// What each message holds, the same as src/watch/messages-bodies.ts and checked by the same limits. A
// watch can be lost and a wrist is seen, so this is the whole of what may be here: never kilos, drinks,
// money, messages, memories, sleep, heart rate, or anything of another member but the table's and the
// room's fields. The list of fields is held by src/watch/__tests__/messages-fields.test.ts.

import Foundation

/** How things are for the person today. */
struct NoteBody: LinkContent {
  struct Group: Codable, Equatable {
    let id: String
    let name: String
  }

  struct Week: Codable, Equatable {
    let score: Int
    let outOf: Int
  }

  struct Sessions: Codable, Equatable {
    let done: Int
    let target: Int
  }

  struct TableRow: Codable, Equatable {
    let place: Int
    let initial: String
    let score: Int
    let you: Bool
    let crown: Bool
  }

  enum ShelfPlace: String, Codable {
    case next, last, book
  }

  struct ShelfRow: Codable, Equatable {
    let id: String
    let `as`: ShelfPlace
  }

  /** The iPhone's own date: on a later day none of the figures is shown. */
  let day: String
  /** One this watch does not know is drawn as the default. */
  let look: String
  let group: Group
  /** The lamps are `outOf` of them with `score` lit; nil with no week. */
  @Nullable var week: Week?
  @Nullable var sessions: Sessions?
  let trainedToday: Int
  /** The day "Dry today?" asks about; nil when there is nothing to ask. */
  @Nullable var askDry: String?
  /** Whether the voice is on in the iPhone's player. Only carried for now: nothing here speaks. */
  let voice: Bool
  let table: [TableRow]
  /** The workouts to keep, in order; any other is deleted. */
  let workouts: [ShelfRow]
  /** The facts the iPhone handled: each is forgotten. */
  let handled: [String]

  var fits: Bool {
    Link.isDay(day) && Link.isLook(look) && Link.isGroupId(group.id)
      && (1...40).contains(group.name.unicodeScalars.count) && Link.isOneLine(group.name)
      && weekFits && (0...Link.groupMost).contains(trainedToday)
      && (askDry.map(Link.isDay) ?? true) && tableFits && workoutsFit
      && Link.areRefs(handled, most: Link.handledMost)
  }

  private var weekFits: Bool {
    let whole = 0...Link.weekMost
    let count = 0...99
    return (week.map { whole.contains($0.score) && whole.contains($0.outOf) } ?? true)
      && (sessions.map { count.contains($0.done) && count.contains($0.target) } ?? true)
  }

  private var tableFits: Bool {
    table.count <= Link.groupMost
      && table.allSatisfy {
        (1...Link.groupMost).contains($0.place) && Link.isInitial($0.initial)
          && (0...Link.weekMost).contains($0.score)
      }
  }

  private var workoutsFit: Bool {
    Link.areRefs(workouts.map(\.id), most: Link.workoutsMost)
      && workouts.dropFirst().allSatisfy { $0.as == .book }
  }
}

struct ClearBody: LinkContent {
  var fits: Bool { true }
}

/** Whose words a workout is, for the "Written by AI" line: a coach's have it, and the app's own do not.
    nil for a person's own, or one the iPhone cannot tell. */
enum WorkoutWriter: String, Codable {
  case trainer, chef, app
}

/** One workout to have ready, whole; its id is the message's. */
struct WorkoutBody: LinkContent {
  @Nullable var itemId: String?
  let type: CheckInType
  @Nullable var writer: WorkoutWriter?
  @Nullable var programme: ProgrammeSession?
  let workout: Workout

  var fits: Bool {
    Link.isItemId(itemId) && (programme?.fits ?? true) && workout.fits
  }
}

/** The workout under way, from the device that has it. */
struct StateBody: LinkContent {
  let run: String
  let turn: Int
  let rev: Int
  /** Said by the device it began on, and the same from then on, whichever has it. */
  @Nullable var writer: WorkoutWriter?
  let player: Player

  var fits: Bool {
    Link.isRef(run) && Link.isTurn(turn) && (0...Link.turnMost).contains(rev) && player.fits
  }
}

/** How the others in the room are doing, and never the person themself. */
struct RoomBody: LinkContent {
  enum PersonState: String, Codable {
    case `in`, going, paused, done, stopped
  }

  struct Person: Codable, Equatable {
    let initial: String
    let state: PersonState
    let step: Int
    let steps: Int
  }

  let run: String
  /** False while the iPhone has no signal: the marks go grey. */
  let live: Bool
  let people: [Person]

  var fits: Bool {
    Link.isRef(run) && people.count < Link.groupMost
      && people.allSatisfy {
        Link.isInitial($0.initial) && (1...Link.movesMost).contains($0.steps)
          && (0...$0.steps).contains($0.step)
      }
  }
}

/** The workouts this watch has whole. */
struct HeldBody: LinkContent {
  let workouts: [String]

  var fits: Bool { Link.areRefs(workouts, most: Link.workoutsMost) }
}

/** What was tapped, for the device that has the workout. */
struct ActBody: LinkContent {
  enum Action: String, Codable {
    case done, skip, pause, resume, finish
  }

  let run: String
  let action: Action
  /** The step it was drawn for, with Done and Skip; nil with the rest. */
  @Nullable var step: Int?

  var fits: Bool {
    let namesAStep = action == .done || action == .skip
    return Link.isRef(run) && (step != nil) == namesAStep && (step.map(Link.isStepPlace) ?? true)
  }
}

/** The group the button named when it was pressed. */
struct PintBody: LinkContent {
  let group: String

  var fits: Bool { Link.isGroupId(group) }
}

struct DryBody: LinkContent {
  enum Answer: String, Codable {
    case dry, drink
  }

  let day: String
  let answer: Answer

  var fits: Bool { Link.isDay(day) }
}

struct FinishedBody: LinkContent {
  let run: String
  let turn: Int
  /** True when it is in Apple Health, which is then how it becomes a check-in. */
  let saved: Bool
  let player: Player

  var fits: Bool {
    Link.isRef(run) && Link.isTurn(turn) && player.fits && player.finishedAt != nil
  }
}

struct AnswerBody: LinkContent {
  enum Result: String, Codable, CaseIterable {
    case done, late, busy, refused, unread
    case notHere = "not_here"
    case signedOut = "signed_out"
    case noSignal = "no_signal"
  }

  let result: Result

  var fits: Bool { true }
}
