// What is in front (PRD-009 US-907): which page, and the one sheet over it. Every screen that opens or
// closes something says so here, so two things are never open at once (Sheets, Core). The system draws
// the key that closes a sheet.

import Observation
import SwiftUI

@MainActor
@Observable
final class Front {
  var page = WristPage.today
  /** The page of the workout that is going. */
  var step = WorkoutPage.step
  private var sheets = Sheets()

  var sheet: WristSheet? { sheets.shown }
  /** What came up by itself and was closed. */
  var seen: Seen { sheets.seen }
  /** One that was closed is not off the screen yet. */
  var isLeaving: Bool { sheets.isLeaving }

  func show(_ one: WristSheet) { sheets = sheets.opening(one) }

  /** Closes this one, and none that has taken its place. */
  func close(_ one: WristSheet) { sheets = sheets.closing(one) }

  /** What is due by itself now. */
  func due(_ one: ComesUp?) { sheets = sheets.showing(one) }

  /** The one that was closed is off the screen. */
  func gone() { sheets = sheets.gone() }

  /** Starts a workout, with what has to be asked first. */
  func start(_ id: String, on watch: WatchHolder) {
    if watch.startAsks.isEmpty {
      if !watch.start(id) { show(.said(Words.notHere)) }
    } else {
      show(.start(id))
    }
  }

  /** What was pressed in a workout, and what to say when it could not be done. */
  func press(_ action: PlayerAction, on watch: WatchHolder) {
    Task {
      if let said = await watch.press(action) { show(.said(said)) }
    }
  }
}
