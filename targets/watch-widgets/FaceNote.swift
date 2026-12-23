// What the watch app leaves for the face, and all a face may ever know (PRD-009 US-910): the day, the look
// and the week. Never a dry answer, a streak, a name, a message or the pint button: a face is seen by
// whoever is across the table. On a later day than the note's, and with no note, it says to open the app.

import Foundation
import WidgetKit

struct FaceLeft: Decodable, Equatable {
  struct Week: Decodable, Equatable {
    let score: Int
    let outOf: Int
  }

  let v: Int
  let day: String
  let look: String
  let week: Week?

  /** What the app left; nil when there is none, or it is of another version. */
  static func read() -> FaceLeft? {
    let text = UserDefaults(suiteName: FaceNames.appGroup)?.string(forKey: FaceNames.noteKey)
    let left = text.flatMap { try? JSONDecoder().decode(FaceLeft.self, from: Data($0.utf8)) }
    return left?.v == FaceNames.noteVersion ? left : nil
  }
}

enum FaceShows: Equatable {
  /** So many lamps, so many of them lit, in a look's colours. */
  case week(lit: Int, all: Int, look: String)
  case openTheApp

  init(_ left: FaceLeft?, on day: String) {
    guard let left, let week = left.week, week.outOf > 0, day <= left.day else {
      self = .openTheApp
      return
    }
    self = .week(lit: min(max(week.score, 0), week.outOf), all: week.outOf, look: left.look)
  }
}

struct WeekEntry: TimelineEntry {
  let date: Date
  let shows: FaceShows
}

/** Drawn when the app leaves another note, and at the end of the day. It asks nobody for anything. */
struct WeekProvider: TimelineProvider {
  private static let madeUp = FaceShows.week(lit: 10, all: 14, look: "")

  func placeholder(in context: Context) -> WeekEntry {
    WeekEntry(date: .now, shows: WeekProvider.madeUp)
  }

  func getSnapshot(in context: Context, completion: @escaping (WeekEntry) -> Void) {
    completion(context.isPreview ? placeholder(in: context) : entry(at: .now, FaceLeft.read()))
  }

  func getTimeline(in context: Context, completion: @escaping (Timeline<WeekEntry>) -> Void) {
    let now = Date.now
    let left = FaceLeft.read()
    let midnight = Calendar.current.nextDate(
      after: now, matching: DateComponents(hour: 0), matchingPolicy: .nextTime)
    let entries = [now, midnight].compactMap { $0 }.map { entry(at: $0, left) }
    completion(Timeline(entries: entries, policy: .never))
  }

  private func entry(at date: Date, _ left: FaceLeft?) -> WeekEntry {
    WeekEntry(date: date, shows: FaceShows(left, on: WeekProvider.day(of: date)))
  }

  /** As the note has its day: "2027-02-01", on the watch's own clock. */
  private static func day(of date: Date) -> String {
    var calendar = Calendar(identifier: .gregorian)
    calendar.timeZone = .current
    let parts = calendar.dateComponents([.year, .month, .day], from: date)
    return String(format: "%04d-%02d-%02d", parts.year ?? 0, parts.month ?? 0, parts.day ?? 0)
  }
}

struct StartEntry: TimelineEntry {
  let date: Date
}

struct StartProvider: TimelineProvider {
  func placeholder(in context: Context) -> StartEntry { StartEntry(date: .now) }

  func getSnapshot(in context: Context, completion: @escaping (StartEntry) -> Void) {
    completion(StartEntry(date: .now))
  }

  func getTimeline(in context: Context, completion: @escaping (Timeline<StartEntry>) -> Void) {
    completion(Timeline(entries: [StartEntry(date: .now)], policy: .never))
  }
}
