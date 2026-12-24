// The screens' measures (PRD-009 US-907, US-908). Each was drawn twice, at 40 mm (162 x 197) and at 49 mm
// (205 x 251), and is worked out in between for every other watch. Words also grow with the size the
// person picked, by at most 1.4 (watch standard W3.2). Pure.

struct WristSize: Equatable {
  static let smallWidth = 162.0
  static let largeWidth = 205.0
  static let growsMost = 1.4

  let width: Double
  let height: Double
  /** How much larger than usual the person has words, 1 to 1.4. */
  let grown: Double

  init(width: Double, height: Double, grown: Double = 1) {
    self.width = width
    self.height = height
    self.grown = min(max(grown, 1), WristSize.growsMost)
  }

  /** 0 on the smallest watch and 1 on the largest; a little beyond, on one that is larger still. */
  private var share: Double {
    let share = (width - WristSize.smallWidth) / (WristSize.largeWidth - WristSize.smallWidth)
    return min(max(share, 0), 1.2)
  }

  /** A measure as it was drawn on the two. */
  func at(_ small: Double, _ large: Double) -> Double { small + (large - small) * share }

  /** The same for words. */
  func words(_ small: Double, _ large: Double) -> Double { at(small, large) * grown }

  /** From one measure at the usual size to another where words are at their largest. */
  func between(_ usual: Double, _ largest: Double) -> Double {
    usual + (largest - usual) * (grown - 1) / (WristSize.growsMost - 1)
  }

  /** Left of the words, and the same on the right. */
  var margin: Double { at(12, 26) }
  var middle: Double { width / 2 }
}
