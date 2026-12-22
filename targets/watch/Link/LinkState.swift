// What the link needs of whatever keeps the person's things on the watch. Core's Wrist is that: it
// decides what is taken, kept and taken away, and says what is left to do. The link asks it and does
// the rest. Said as a protocol so the link is held by tests of its own.

import Foundation

#if canImport(FourteenCore)
  @testable import FourteenCore
#endif

/** What is left for the link to do once something has changed. */
enum LinkWork: Equatable {
  /** The workout this watch was running is gone: its session ends, and nothing of it is saved or sent. */
  case endWorkout
  /** The iPhone has the workout now: the screen says so. */
  case sayItGaveWay
  /** Send the workout under way, as a message. */
  case sendState
  /** Hand this watch's own context over again. */
  case renewContext
  /** Put these in the system's queue, in order, but for those already there. */
  case sendFacts([String])
}

struct LinkTook<State> {
  let state: State
  var work: [LinkWork] = []
  /** What to answer an Ask that came with; for a reply, what the iPhone answered. */
  var result: AnswerBody.Result?
  var drops: [LinkDrop] = []
}

protocol LinkState: Equatable {
  /** What was kept, from the text it was kept as; nobody when there is none or it cannot be read. */
  static func read(_ text: String?) -> Self
  func text() throws -> String

  /** The person all of it is of; nil when there is nobody. */
  var mark: String? { get }
  /** False while the figures are gone and only facts are kept: then no screen shows anything of them. */
  var isShown: Bool { get }
  /** This watch's own context: what it holds, and the workout when it has it. */
  var given: [LinkBody] { get }
  /** Every fact kept, as the text that crosses, oldest first. */
  var factTexts: [String] { get }
  /** What the watch face may know, as one text; nil takes away what it had. */
  var faceText: String? { get }

  func took(context texts: [String], at now: Moment, in zone: TimeZone) -> LinkTook<Self>
  /** One text that came by itself: a message, or a file's. */
  func took(_ text: String, at now: Moment, in zone: TimeZone) -> LinkTook<Self>
  func took(reply texts: [String], at now: Moment, in zone: TimeZone) -> LinkTook<Self>
  /** The clock read again: what was kept too long goes. */
  func took(clockAt now: Moment, in zone: TimeZone) -> LinkTook<Self>
}
