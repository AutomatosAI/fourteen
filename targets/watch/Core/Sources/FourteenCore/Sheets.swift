// The one thing that may stand over the pages, or over a workout (PRD-009 US-907, US-908): what a person
// opened, or what came up by itself. One at a time. What came up by itself is had once the person closes
// it, and never when something else took its place on the screen: then it comes up again. Pure.

import Foundation

enum WristSheet: Identifiable, Equatable {
  case dry
  case pint
  case start(String)
  case finish
  case said(Said)
  /** One that came up by itself. */
  case up(ComesUp)

  var id: String {
    switch self {
    case .dry: return "dry"
    case .pint: return "pint"
    case .start(let id): return "start-\(id)"
    case .finish: return "finish"
    case .said(let said): return "said-\(said.plain)"
    case .up(.gaveWay): return "gave-way"
    case .up(.ended(let over)): return "ended-\(over.run)"
    case .up(.askHealth(let run)): return "health-\(run)"
    case .up(.trouble(let trouble, let run)): return "\(trouble)-\(run)"
    }
  }
}

struct Sheets: Equatable {
  /** What is to be there, or will be once the last one is off the screen. */
  private var next: WristSheet?
  private(set) var seen = Seen()
  /** The one that was closed is still on its way out: the system shows no other before it is gone. */
  private(set) var isLeaving = false

  /** What the screen has now. */
  var shown: WristSheet? { isLeaving ? nil : next }

  /** A person asked for this one, or this is the answer to what they did. */
  func opening(_ one: WristSheet) -> Sheets {
    var after = self
    after.next = one
    return after
  }

  /** The person closed this one. None that has taken its place goes with it. */
  func closing(_ one: WristSheet) -> Sheets {
    guard shown == one else { return self }
    var after = self
    if case .up(let had) = one { after.seen = seen.having(had) }
    after.next = nil
    after.isLeaving = true
    return after
  }

  /** What is due comes up when nothing else is there, and one that is no longer due goes. */
  func showing(_ due: ComesUp?) -> Sheets {
    if let next, !next.isUp { return self }
    var after = self
    after.next = due.map(WristSheet.up)
    return after
  }

  /** The one that was closed is off the screen. */
  func gone() -> Sheets {
    var after = self
    after.isLeaving = false
    return after
  }
}

extension WristSheet {
  fileprivate var isUp: Bool {
    if case .up = self { return true }
    return false
  }
}
