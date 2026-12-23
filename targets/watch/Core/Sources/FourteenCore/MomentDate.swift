// A moment as the system's own date, and back: one way for all of the app, so a step's end is never read
// as just before it.

import Foundation

extension Moment {
  init(date: Date) { self = Moment((date.timeIntervalSince1970 * 1_000).rounded()) }

  var date: Date { Date(timeIntervalSince1970: Double(self) / 1_000) }
}
