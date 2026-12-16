// What "Your week" shows for a note at a moment: the same rules as the app's
// (src/widgets/build.ts weekWidgetView), held there by tests. On a later day than the note's, or
// with no note, it is "Open Fourteen".

import Foundation

struct WeekLines {
  let group: String
  let score: String?
  let sessions: String?
  let trained: String
  let asOf: String
  let crown: String?
  let sessionsBar: (label: String, value: String, share: Double)
  let dryDaysBar: (label: String, value: String, share: Double)
  let a11y: String

  static func fill(_ template: String, _ values: [String]) -> String {
    values.enumerated().reduce(template) { text, pair in
      text.replacingOccurrences(of: "{\(pair.offset)}", with: pair.element)
    }
  }

  private static func share(_ bar: WidgetBar) -> Double {
    bar.target == 0 ? 0 : min(Double(bar.done) / Double(bar.target), 1)
  }

  private static func crownLine(_ crown: [CrownHolder]?) -> String? {
    guard let crown else { return nil }
    if crown.isEmpty { return Copy.noCrown }
    let names = crown.map { $0.you ? Copy.crownYou : $0.name }
    return fill(Copy.crown, [names.joined(separator: Copy.crownJoin)])
  }

  /** The lines for a note on its day; nil on a later day or with no note ("Open Fourteen"). */
  static func of(_ note: WidgetNote?, at moment: Date) -> WeekLines? {
    guard let note, Days.key(of: moment) <= note.day else { return nil }
    let score = note.week.map { fill(Copy.score, [String($0.score), String($0.outOf)]) }
    let sessions = note.sessions.map { fill(Copy.sessions, [String($0.done), String($0.target)]) }
    let trained = fill(Copy.trained, [String(note.trainedToday)])
    let asOf = fill(Copy.asOf, [Days.clock(ofIso: note.asOf)])
    let bars = note.groupBars
    let a11y =
      score == nil
      ? fill(Copy.noWeekA11y, [note.group, trained, asOf])
      : fill(Copy.weekA11y, [note.group, score ?? "", sessions ?? "", trained, asOf])
    return WeekLines(
      group: note.group,
      score: score,
      sessions: sessions,
      trained: trained,
      asOf: asOf,
      crown: crownLine(note.crown),
      sessionsBar: (
        Copy.groupSessions,
        fill(Copy.bar, [String(bars.sessions.done), String(bars.sessions.target)]),
        share(bars.sessions)
      ),
      dryDaysBar: (
        Copy.groupDryDays,
        fill(Copy.bar, [String(bars.dryDays.done), String(bars.dryDays.target)]),
        share(bars.dryDays)
      ),
      a11y: a11y
    )
  }
}
