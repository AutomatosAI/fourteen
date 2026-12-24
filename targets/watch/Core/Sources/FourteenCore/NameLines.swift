// The name of a move, broken into lines (PRD-009 US-908): the first beside the clock, which is narrower,
// the rest across the screen, and "…" at the end of one that is longer than it may be. It never shrinks.
// A name is at most 60 characters. How wide a text is, is handed in, so this is the same on the wrist
// and in a test. Pure.

struct NameLines: Equatable {
  private static let more = "…"

  let lines: [String]

  /** Three lines; two where words are drawn much larger; and one while the iPhone is away, because that
      has a line of its own and its key takes the foot. */
  static func most(grown: Double, isAway: Bool) -> Int { isAway ? 1 : grown > 1.15 ? 2 : 3 }

  init(
    _ name: String, most: Int = 3, first: Double, rest: Double, wide: (String) -> Double
  ) {
    var lines: [String] = []
    var line = ""
    for word in name.split(separator: " ").map(String.init) {
      // too wide to stand beside the clock, and not for a line of its own: it goes under it
      let isUnderClock = lines.isEmpty && line.isEmpty && wide(word) > first && wide(word) <= rest
      let longer = line.isEmpty ? word : "\(line) \(word)"
      if isUnderClock {
        lines.append("")
        line = word
      } else if line.isEmpty || wide(longer) <= (lines.isEmpty ? first : rest) {
        line = longer
      } else {
        lines.append(line)
        line = word
      }
    }
    lines.append(line)
    self.lines = NameLines.fitted(lines, most: most, first: first, rest: rest, wide: wide)
  }

  /** Past the most there may be, the last says there is more. A word wider than its line is cut. */
  private static func fitted(
    _ lines: [String], most: Int, first: Double, rest: Double, wide: (String) -> Double
  ) -> [String] {
    lines.prefix(most).enumerated().map { index, line in
      let room = index == 0 ? first : rest
      let isCut = index == most - 1 && lines.count > most
      let text = isCut ? line + more : line
      return wide(text) <= room ? text : cut(line, to: room, wide: wide)
    }
  }

  private static func cut(_ line: String, to room: Double, wide: (String) -> Double) -> String {
    var short = line
    while !short.isEmpty, wide(short + more) > room { short.removeLast() }
    while short.last == " " { short.removeLast() }
    return short + more
  }
}
