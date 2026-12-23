// What the watch shows (PRD-009 US-907, US-908; docs/watch-link.md, `note`): the screens draw what is
// said here and work out nothing. The words are theirs. A note of a day that is over shows no figure,
// no table and no question: "Open Fourteen on your iPhone." The workouts stay, because starting one
// needs no iPhone, and so does the group the pint button names, because the press is asked of an iPhone
// that has to be near anyway.

import Foundation

enum WristPage: String, CaseIterable {
  case today, workout, group
}

/** The whole of the app at one moment. */
enum Showing: Equatable {
  /** Nobody: signed out, not opened yet, or 14 days with no word. "Open Fourteen on your iPhone." */
  case openIPhone
  /** The three pages, opened at Today. */
  case pages(WristPages)
  /** A workout going, on this device or the other, over the pages. */
  case workout(WorkoutScreen)
}

struct WristPages: Equatable {
  /** What a day's note says, all of it out of date with the day. */
  struct Figures: Equatable {
    let week: NoteBody.Week?
    let sessions: NoteBody.Sessions?
    let trainedToday: Int
    /** "Dry today?" is asked while this is there. Hidden with the wrist down. */
    let askDry: String?
    let table: [NoteBody.TableRow]
  }

  struct Ready: Equatable {
    let id: String
    let `as`: NoteBody.ShelfPlace
    let made: WorkoutBody
  }

  /** One the watch does not know is drawn as the default. */
  let look: String
  let group: NoteBody.Group
  /** nil on a new day, until the iPhone has said how things are: Today and Group ask for it. */
  let figures: Figures?
  /** Whole on this watch, the first to show first. */
  let workouts: [Ready]
}

struct WorkoutScreen: Equatable {
  enum Beside: Equatable {
    /** The others in the room; grey when `live` is false. */
    case room(people: [RoomBody.Person], live: Bool)
    case next(PlayerStep.OfMove?)
  }

  /** Read at this moment: a clock that has run out has moved it on. */
  let underway: Underway
  let step: PlayerStep
  let beside: Beside
  /** The iPhone has the workout and cannot be reached: the count goes on, and the screen says so and
      offers Carry on here. */
  let canCarryOn: Bool

  var player: Player { underway.player }
  /** Whose words it is, whichever device has it: a coach's are drawn with "Written by AI". */
  var writer: WorkoutWriter? { underway.state.writer }
}

/** What the watch app leaves for the face, and all a face may ever know (US-910): the week. */
struct FaceNote: Codable, Equatable {
  static let version = 1

  let v: Int
  /** On a later day the face says "Open Fourteen". */
  let day: String
  let look: String
  @Nullable var week: NoteBody.Week?
}

extension Wrist {
  /** What was kept too long is not shown, whether or not anybody has asked for it to go. */
  func showing(at now: Moment, in zone: TimeZone, isInReach: Bool) -> Showing {
    tidied(at: now, in: zone).drawn(at: now, in: zone, isInReach)
  }

  private func drawn(at now: Moment, in zone: TimeZone, _ isInReach: Bool) -> Showing {
    if let live = going(at: now, in: zone), let shown = screen(live, isInReach) {
      return .workout(shown)
    }
    guard let note else { return .openIPhone }
    return .pages(
      WristPages(
        look: note.look, group: note.group, figures: figures(of: note, at: now, in: zone),
        workouts: note.workouts.compactMap { row in
          workouts[row.id].map { WristPages.Ready(id: row.id, as: row.as, made: $0) }
        }))
  }

  /** nil when there is nobody, or no longer: then what the face had is taken away. */
  var face: FaceNote? {
    note.map { FaceNote(v: FaceNote.version, day: $0.day, look: $0.look, week: week(of: $0)) }
  }

  /** The week with a Yes to "Dry today?" already in it: the server counts one for a dry day, and until
      the iPhone has the answer its figure is one short. The app and the face say the same. */
  private func week(of note: NoteBody) -> NoteBody.Week? {
    let isDry = facts.contains {
      if case .dry(let answered) = $0.body {
        return answered.day == note.askDry && answered.answer == .dry
      }
      return false
    }
    return note.week.map {
      NoteBody.Week(score: min($0.outOf, $0.score + (isDry ? 1 : 0)), outOf: $0.outOf)
    }
  }

  private func figures(of note: NoteBody, at now: Moment, in zone: TimeZone) -> WristPages.Figures? {
    guard isToday(at: now, in: zone) else { return nil }
    return WristPages.Figures(
      week: week(of: note), sessions: note.sessions, trainedToday: note.trainedToday,
      askDry: askedDay(at: now, in: zone), table: note.table)
  }

  private func screen(_ live: Underway, _ isInReach: Bool) -> WorkoutScreen? {
    let steps = live.player.workout.steps
    guard let step = live.player.step(in: steps) else { return nil }
    let others = room.flatMap { $0.body.run == live.run ? $0.body : nil }
    let beside =
      others.map { WorkoutScreen.Beside.room(people: $0.people, live: $0.live && isInReach) }
      ?? .next(steps.nextMove(after: live.player.index))
    return WorkoutScreen(
      underway: live, step: step, beside: beside, canCarryOn: !live.isMine && !isInReach)
  }
}
