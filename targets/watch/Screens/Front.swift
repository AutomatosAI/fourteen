// What is in front (PRD-009 US-907): which page, and the one sheet over it. Every screen that opens or
// closes something says so here, so two things are never open at once.

import Observation
import SwiftUI

/** What can stand over the pages, or over a workout. The system draws the key that closes it. */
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

@MainActor
@Observable
final class Front {
  var page = WristPage.today
  /** The page of the workout that is going. */
  var step = WorkoutPage.step
  var sheet: WristSheet?
  private(set) var seen = Seen()
  /** The one that is open, or was until it was closed: it is seen once it is gone. */
  @ObservationIgnored private var last: ComesUp?

  /** Closes this one, and none that has taken its place. */
  func close(_ one: WristSheet) {
    if sheet == one { sheet = nil }
  }

  /** What is due comes up when nothing else is open, and one that is no longer due goes. */
  func show(_ due: ComesUp?) {
    if case .up(let open)? = sheet, open != due { sheet = due.map(WristSheet.up) }
    if sheet == nil { sheet = due.map(WristSheet.up) }
    if case .up(let open)? = sheet { last = open }
  }

  /** A sheet is gone, whoever closed it. What it was, when it had come up by itself. */
  func closed() -> ComesUp? {
    guard let gone = last else { return nil }
    seen = seen.having(gone)
    last = nil
    return gone
  }

  /** Starts a workout, with what has to be asked first. */
  func start(_ id: String, on watch: WatchHolder) {
    if watch.startAsks.isEmpty {
      if !watch.start(id) { sheet = .said(Words.notHere) }
    } else {
      sheet = .start(id)
    }
  }

  /** What was pressed in a workout, and what to say when it could not be done. */
  func press(_ action: PlayerAction, on watch: WatchHolder) {
    Task {
      if let said = await watch.press(action) { sheet = .said(said) }
    }
  }
}
