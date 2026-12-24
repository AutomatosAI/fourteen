// What comes up over the app by itself, one thing at a time and each once (PRD-009 US-907, US-908): the
// iPhone's workout took this one's place, a workout ended, Apple Health has still to be asked about, or
// this workout goes on with no session. What was seen is kept while the app is open and no longer. Pure.

import Foundation

enum ComesUp: Equatable {
  case gaveWay
  case ended(Finishing)
  /** A workout is going that Apple Health was not asked about, as when it began on the iPhone. */
  case askHealth(run: String)
  case trouble(SessionTrouble, run: String)
}

/** What there is to say at this moment. */
struct ToSay: Equatable {
  var gaveWay = false
  var ended: Finishing?
  /** The workout that is going. */
  var run: String?
  var isAskDue = false
  var trouble: SessionTrouble?
}

/** Which of it the person has had. */
struct Seen: Equatable {
  private var ended: String?
  private var asked: String?
  private var troubled: String?

  /** The first that is still to be seen. That this watch gave way is the link's to remember. */
  func next(of now: ToSay) -> ComesUp? {
    if now.gaveWay { return .gaveWay }
    if let over = now.ended, over.run != ended { return .ended(over) }
    guard let run = now.run else { return nil }
    if now.isAskDue, run != asked { return .askHealth(run: run) }
    if let trouble = now.trouble, run != troubled { return .trouble(trouble, run: run) }
    return nil
  }

  func having(_ one: ComesUp) -> Seen {
    var next = self
    switch one {
    case .gaveWay: break
    case .ended(let over): next.ended = over.run
    case .askHealth(let run): next.asked = run
    case .trouble(_, let run): next.troubled = run
    }
    return next
  }
}
