// The note the app leaves for the widgets (src/widgets/note.ts, US-308), read from the App
// Group's shared defaults. A note that is missing, of another version or not whole is no note:
// the widget then says "Open Fourteen". The widget makes no call of its own and holds no sign-in.

import Foundation

struct WidgetBar: Decodable {
  let done: Int
  let target: Int
}

struct GroupBars: Decodable {
  let sessions: WidgetBar
  let dryDays: WidgetBar
}

struct WeekScore: Decodable {
  let score: Int
  let outOf: Int
}

struct CrownHolder: Decodable {
  let name: String
  let you: Bool
}

struct WidgetNote: Decodable {
  let v: Int
  let day: String
  let asOf: String
  let look: String
  let group: String
  let week: WeekScore?
  let sessions: WidgetBar?
  let trainedToday: Int
  let groupBars: GroupBars
  let crown: [CrownHolder]?

  /** The note the app left, or none. */
  static func read() -> WidgetNote? {
    guard
      let defaults = UserDefaults(suiteName: Generated.appGroup),
      let json = defaults.string(forKey: Generated.noteKey),
      let data = json.data(using: .utf8),
      let note = try? JSONDecoder().decode(WidgetNote.self, from: data),
      note.v == Generated.noteVersion
    else { return nil }
    return note
  }

  /** A made-up week for the widget gallery: never a real person's. */
  static let preview = WidgetNote(
    v: Generated.noteVersion,
    day: Days.key(of: Date()),
    asOf: Days.isoNow(),
    look: Generated.defaultLook,
    group: Copy.previewGroup,
    week: WeekScore(score: 10, outOf: 14),
    sessions: WidgetBar(done: 3, target: 4),
    trainedToday: 3,
    groupBars: GroupBars(
      sessions: WidgetBar(done: 41, target: 65),
      dryDays: WidgetBar(done: 77, target: 155)
    ),
    crown: [CrownHolder(name: Copy.crownYou, you: true)]
  )
}

/** The phone's own day and clock, as the app writes and reads them (src/lib/local-day.ts). */
enum Days {
  private static let dayFormat: DateFormatter = {
    let format = DateFormatter()
    format.locale = Locale(identifier: "en_US_POSIX")
    format.calendar = Calendar(identifier: .gregorian)
    format.dateFormat = "yyyy-MM-dd"
    return format
  }()

  private static let clockFormat: DateFormatter = {
    let format = DateFormatter()
    format.locale = Locale(identifier: "en_US_POSIX")
    format.dateFormat = "HH:mm"
    return format
  }()

  private static let iso: ISO8601DateFormatter = {
    let format = ISO8601DateFormatter()
    format.formatOptions = [.withInternetDateTime, .withFractionalSeconds]
    return format
  }()

  /** "2027-01-17" on the phone's clock. */
  static func key(of date: Date) -> String {
    dayFormat.timeZone = TimeZone.current
    return dayFormat.string(from: date)
  }

  /** "18:04" for the note's asOf, or empty when it cannot be read. */
  static func clock(ofIso text: String) -> String {
    guard let date = iso.date(from: text) else { return "" }
    clockFormat.timeZone = TimeZone.current
    return clockFormat.string(from: date)
  }

  static func isoNow() -> String {
    iso.string(from: Date())
  }

  /** The start of the next day on the phone's clock: the widget turns to "Open Fourteen" then. */
  static func nextMidnight(after date: Date) -> Date {
    let calendar = Calendar.current
    let start = calendar.startOfDay(for: date)
    return calendar.date(byAdding: .day, value: 1, to: start) ?? date.addingTimeInterval(86_400)
  }
}
