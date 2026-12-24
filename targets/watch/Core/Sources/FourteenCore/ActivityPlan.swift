// Where everything is in a workout's step (PRD-009 US-908), worked out from the watch's size, the words
// at the top and how wide the count is. A move is an accent disc that rises from the foot with the count
// in it; a rest is black with a ring. The name is never cut short of three lines and the count never
// under 46 points, so what gives way is the disc's height, and after that the count's size, as little
// as will do. Room is always kept for the heart rate, so nothing moves when it comes. Pure.

struct ActivityPlan: Equatable {
  enum Kind: Equatable {
    /** A move in reps: the disc, with Done at the foot. */
    case reps
    /** A timed move: a smaller disc under a rim. */
    case timed
    /** Black, and a ring. */
    case rest
  }

  /** What is under the count. */
  enum Foot: Equatable {
    case button
    case words(lines: Int)
  }

  struct Wanted {
    let kind: Kind
    let foot: Foot
    /** Where the words at the top end. */
    let wordsEnd: Double
    /** How wide the count is at so many points. */
    let wide: (Double) -> Double
  }

  /** A digit's height for each point of its size. */
  static let digit = 0.705

  /** The top of the disc, or of the ring round it. */
  let top: Double
  /** The disc, its middle in the middle of the screen; nil in a rest. */
  let disc: Disc?
  /** The arc of the time left; nil in reps. */
  let arc: Disc?
  let arcWidth: Double
  let count: Count
  /** The middle of the heart rate. */
  let heart: Double
  let button: Box?
  /** The top of the words under the count. */
  let words: Double

  struct Disc: Equatable {
    let top: Double
    let radius: Double
    var middle: Double { top + radius }
  }

  struct Count: Equatable {
    let size: Double
    let middle: Double
    var top: Double { middle - size * ActivityPlan.digit / 2 }
    var end: Double { middle + size * ActivityPlan.digit / 2 }
  }

  struct Box: Equatable {
    let top: Double
    let width: Double
    let height: Double
    var end: Double { top + height }
  }
}

extension ActivityPlan {
  init(_ wanted: Wanted, on size: WristSize) {
    let top = max(size.at(52, 66), wanted.wordsEnd + size.at(6, 7))
    let isLow = top > size.at(52, 66)
    let rim = size.at(7, 9)
    let gap = size.at(5, 6)
    let isDisc = wanted.kind != .rest
    let disc = ActivityPlan.disc(wanted.kind, top: top, under: rim + gap, on: size)
    let ring = size.at(10, 12)
    let button = wanted.foot == .button ? Box.foot(wanted.kind, isLow: isLow, on: size) : nil
    let inside = disc?.top ?? top + ring + size.at(2, 3)
    let room = Room(
      top: inside + size.at(20, 25),
      end: Room.end(wanted, button: button, on: size),
      usualEnd: button.map { $0.top - size.at(12, 15) } ?? size.at(136.6, 172.5),
      most: Room.most(wanted, on: size),
      least: size.at(46, 58))
    // the disc is wider than the screen further down: the screen's sides count there
    let sides = size.width - (isDisc ? size.at(20, 28) : size.at(16, 24))
    let count = room.count(wide: wanted.wide) { top in
      min(disc.map { $0.across(at: top) } ?? sides, sides)
    }
    self.init(
      top: top, disc: disc,
      arc: ActivityPlan.arc(wanted.kind, top: top, isRim: isDisc, on: size),
      arcWidth: isDisc ? rim : ring, count: count,
      heart: inside + size.at(12, 14.5), button: button, words: count.end + size.at(7, 8.5))
  }

  private static func disc(
    _ kind: Kind, top: Double, under rim: Double, on size: WristSize
  ) -> Disc? {
    switch kind {
    case .reps: return Disc(top: top, radius: size.at(112, 142))
    case .timed: return Disc(top: top + rim, radius: size.at(100, 127))
    case .rest: return nil
    }
  }

  private static func arc(_ kind: Kind, top: Double, isRim: Bool, on size: WristSize) -> Disc? {
    guard kind != .reps else { return nil }
    let width = isRim ? size.at(7, 9) : size.at(10, 12)
    // both are measured along the middle of the line
    return Disc(top: top + width / 2, radius: isRim ? size.at(108.5, 137.5) : size.at(107, 136))
  }
}

extension ActivityPlan.Disc {
  /** How wide it is at a height of the screen. */
  func across(at y: Double) -> Double {
    let off = radius - (y - top)
    guard abs(off) < radius else { return 0 }
    return 2 * (radius * radius - off * off).squareRoot()
  }
}

extension ActivityPlan.Box {
  /** Done, or Carry on here: a little lower and flatter where the words at the top are long. */
  static func foot(_ kind: ActivityPlan.Kind, isLow: Bool, on size: WristSize) -> ActivityPlan.Box {
    let height = isLow ? size.at(44, 50) : size.at(46, 54)
    let margin = isLow ? size.at(8, 12) : size.at(10, 16)
    let width = kind == .reps ? size.at(110, 137) : size.at(134, 153)
    return ActivityPlan.Box(
      top: size.height - margin - height,
      width: size.between(width, width + size.at(8, 10)), height: height)
  }
}

/** The room the count has, from the heart rate down to what is under it. */
private struct Room {
  let top: Double
  let end: Double
  /** Where it ends when nothing is in the way. */
  let usualEnd: Double
  let most: Double
  let least: Double

  static func end(
    _ wanted: ActivityPlan.Wanted, button: ActivityPlan.Box?, on size: WristSize
  ) -> Double {
    if let button { return button.top - size.at(8, 10) }
    guard case .words(let lines) = wanted.foot else { return size.height }
    let words = Double(lines) * size.words(17, 21.5)
    return size.height - size.at(14, 19) - words - size.at(7, 8.5)
  }

  static func most(_ wanted: ActivityPlan.Wanted, on size: WristSize) -> Double {
    if wanted.kind == .reps { return size.at(68, 86) }
    return wanted.foot == .button ? size.at(51, 64) : size.at(60, 75)
  }

  /** The largest that fits, a point at a time, and never under the least. */
  func count(wide: (Double) -> Double, across: (Double) -> Double) -> ActivityPlan.Count {
    var size = most
    while size > least, !fits(placed(size), wide(size), across) { size -= 1 }
    return placed(max(size, least))
  }

  private func placed(_ size: Double) -> ActivityPlan.Count {
    let height = size * ActivityPlan.digit
    let last = min(max(usualEnd, top + height), max(end, top + height))
    return ActivityPlan.Count(size: size, middle: last - height / 2)
  }

  /** A digit's corners are round, so the disc is measured a little under its top. */
  private func fits(
    _ count: ActivityPlan.Count, _ width: Double, _ across: (Double) -> Double
  ) -> Bool {
    let shoulder = count.top + (count.end - count.top) * 0.2
    return count.top >= top - 0.01 && count.end <= end + 0.01 && width <= across(shoulder)
  }
}
