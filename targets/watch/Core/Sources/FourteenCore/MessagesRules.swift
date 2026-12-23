// The figures and checks both sides hold (src/watch/messages.ts, messages-rules.ts;
// src/watch/contract/rules.json is read by both sides' tests), and what a side does with a message it
// could read: whether it is for the person here, whether a fact was seen before, whether an Ask came
// too late, and which of two states of a workout stands. Pure: every moment is handed in.

import Foundation

enum Link {
  /** Raised when a message changes shape or meaning, and only in a native build. */
  static let version = 1
  /** The one key of every dictionary handed to WCSession. */
  static let key = "fourteen"
  /** The longest text of any kind, in UTF-16 units. */
  static let textMost = 20_000
  static let packMost = 3
  static let askLateMs: Moment = 10_000
  static let askWaitMs: Moment = 20_000
  /** The facts kept until they are handled; past it the oldest goes. */
  static let factsMost = 40
  static let handledMost = 64
  /** With no word from the iPhone for this many days, the figures are hidden and removed. */
  static let quietDaysMost = 14

  static let weekMost = 14
  static let groupMost = 20
  static let workoutsMost = 11
  static let movesMost = 360
  static let turnMost = 1_000_000
  static let momentMost: Moment = 8_640_000_000_000_000

  /** What WCSession is handed on every carrier but a file: texts under one key. */
  static func pack(_ texts: [String]) -> [String: Any] { [key: texts] }

  /** The texts in a dictionary that arrived; none in one that is not ours. */
  static func unpack(_ payload: [String: Any]) -> [String] {
    guard let texts = payload[key] as? [String], texts.count <= packMost else { return [] }
    return texts
  }

  /** True for an Ask that waited too long on the way. */
  static func isLate(at: Moment, now: Moment) -> Bool { now - at > askLateMs }
}

extension LinkKind {
  var senders: [LinkSide] {
    switch self {
    case .note, .clear, .workout, .room: return [.phone]
    case .held, .pint, .dry, .finished: return [.watch]
    case .state, .act, .answer: return [.phone, .watch]
    }
  }

  var carrier: LinkCarrier {
    switch self {
    case .note, .clear, .held: return .context
    case .state, .room: return .messageAndContext
    case .workout: return .file
    case .act, .pint: return .message
    case .dry, .finished: return .userInfo
    case .answer: return .reply
    }
  }

  /** The longest text of this kind, in UTF-16 units. */
  var most: Int {
    switch self {
    case .note: return 8_000
    case .workout, .state, .finished: return Link.textMost
    case .room: return 3_000
    case .held: return 1_000
    case .clear, .act, .pint, .dry, .answer: return 600
    }
  }
}

/** The person a side is showing (nil: nobody), and the facts it has handled. */
struct Holding: Equatable {
  let mark: String?
  let seen: [String]
}

enum Admission: String {
  /** Act on it. */
  case take
  /** Someone else is signed in: everything of the old mark goes first, and then it is taken. */
  case newMark = "new_mark"
  /** Not for the person here: nothing is done with it. */
  case otherMark = "other_mark"
  /** A fact handled before: nothing changes. */
  case seen
}

extension LinkMessage {
  func admission(_ holding: Holding) -> Admission {
    let same = mark == holding.mark
    switch body {
    case .note, .clear: return same ? .take : .newMark
    case .answer: return .take
    case .dry, .finished:
      guard same else { return .otherMark }
      return holding.seen.contains(id) ? .seen : .take
    default: return same ? .take : .otherMark
    }
  }
}

extension LinkDrop {
  /** A note this watch could not read still says who is signed in: when it is not the person here,
      everything of theirs goes. Nothing else dropped does this. */
  func saysSomeoneElse(than holding: Holding) -> Bool {
    kind == .note && mark != nil && mark != holding.mark
  }
}

/** What two states of a workout are told apart by. */
struct Claim: Equatable {
  let run: String
  let turn: Int
  let rev: Int
  let startedAt: Moment
  /** It is finished. */
  let isOver: Bool

  enum Standing: String {
    case held, got, same
  }

  /** Which stands: of one workout the higher turn, then the higher rev. Of two, one still going over one
      that is finished, whichever began later; with both going, or both finished, the one started later
      (the greater run when both began at one moment, so the two devices agree). */
  static func standing(held: Claim, got: Claim) -> Standing {
    if held.run == got.run {
      if (held.turn, held.rev) == (got.turn, got.rev) { return .same }
      return (held.turn, held.rev) > (got.turn, got.rev) ? .held : .got
    }
    if held.isOver != got.isOver { return got.isOver ? .held : .got }
    return newest(held: held, got: got)
  }

  /** The same for a state from the device whose workout is the one held here: its own two workouts have
      not met, and it began the later one in place of the other, going or finished. */
  static func newest(held: Claim, got: Claim) -> Standing {
    guard held.run != got.run else { return standing(held: held, got: got) }
    return (held.startedAt, held.run) > (got.startedAt, got.run) ? .held : .got
  }
}

extension StateBody {
  var claim: Claim {
    Claim(
      run: run, turn: turn, rev: rev, startedAt: player.startedAt, isOver: player.finishedAt != nil)
  }
}
