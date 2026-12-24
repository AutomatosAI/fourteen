// Days on the watch's own clock, the same as src/lib/local-day.ts (src/watch/cases/player.json holds
// both to it). The zone is handed in, so a test can be anywhere and nothing here reads the watch's.

import Foundation

enum LocalDay {
  private static let secondsADay = 86_400

  /** Which day a moment is on, counted from 1970: two on one day are the same number. */
  static func number(of moment: Moment, in zone: TimeZone) -> Int {
    let seconds = floored(moment, by: 1_000) + Moment(zone.secondsFromGMT(for: date(moment)))
    return Int(clamping: floored(seconds, by: Moment(secondsADay)))
  }

  /** The first moment of the day after the one a moment is on. */
  static func next(after moment: Moment, in zone: TimeZone) -> Moment {
    let days = calendar(in: zone)
    let start = days.startOfDay(for: date(moment))
    // from the middle of the next day: one that has no midnight begins when it begins
    let within = days.date(byAdding: .hour, value: 36, to: start) ?? start
    return Moment(date: days.startOfDay(for: within))
  }

  /** The date a moment is on: "2027-02-01". */
  static func text(of moment: Moment, in zone: TimeZone) -> String {
    let parts = calendar(in: zone).dateComponents([.year, .month, .day], from: date(moment))
    return String(format: "%04d-%02d-%02d", parts.year ?? 0, parts.month ?? 0, parts.day ?? 0)
  }

  private static func calendar(in zone: TimeZone) -> Calendar {
    var calendar = Calendar(identifier: .gregorian)
    calendar.timeZone = zone
    return calendar
  }

  private static func date(_ moment: Moment) -> Date {
    Date(timeIntervalSince1970: Double(moment) / 1_000)
  }

  private static func floored(_ value: Moment, by size: Moment) -> Moment {
    value >= 0 ? value / size : (value - size + 1) / size
  }
}
