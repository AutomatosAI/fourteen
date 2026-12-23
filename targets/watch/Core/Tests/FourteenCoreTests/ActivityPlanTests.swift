// The layout of a workout's step (ActivityPlan.swift), at both sizes it was drawn at and one in between:
// where the frames have things, and that nothing touches anything else in the worst of them.

import XCTest

@testable import FourteenCore

final class ActivityPlanTests: XCTestCase {
  private let small = WristSize(width: 162, height: 197)
  private let large = WristSize(width: 205, height: 251)
  private let middle = WristSize(width: 187, height: 223)

  /** As wide as SF Compact Heavy's digits are, or a little wider. */
  private func wide(_ text: String) -> (Double) -> Double {
    let ems = text.reduce(0.0) { $0 + ($1 == ":" ? 0.3 : 0.62) }
    return { $0 * ems }
  }

  private func plan(
    _ kind: ActivityPlan.Kind, _ foot: ActivityPlan.Foot, _ count: String, words end: Double = 25,
    on size: WristSize? = nil
  ) -> ActivityPlan {
    ActivityPlan(
      ActivityPlan.Wanted(kind: kind, foot: foot, wordsEnd: end, wide: wide(count)),
      on: size ?? small)
  }

  func testWhereTheFramesHaveIt() {
    let plank = plan(.timed, .words(lines: 1), "0:24")
    XCTAssertEqual(plank.top, 52)
    XCTAssertEqual(plank.disc, ActivityPlan.Disc(top: 64, radius: 100))
    XCTAssertEqual(plank.count.size, 60)
    XCTAssertEqual(plank.words, 143.6, accuracy: 0.5)
    let squats = plan(.reps, .button, "12")
    XCTAssertEqual(squats.disc, ActivityPlan.Disc(top: 52, radius: 112))
    XCTAssertEqual(squats.count.size, 68)
    XCTAssertEqual(squats.button, ActivityPlan.Box(top: 141, width: 110, height: 46))
    XCTAssertNil(squats.arc)
    let rest = plan(.rest, .words(lines: 1), "0:30")
    XCTAssertNil(rest.disc)
    XCTAssertEqual(rest.arc, ActivityPlan.Disc(top: 57, radius: 107))
    XCTAssertEqual(rest.count, plank.count, "a rest's figures stand where a move's do")
    let largest = plan(.reps, .button, "12", on: large)
    XCTAssertEqual(largest.count.size, 86)
    XCTAssertEqual(largest.button, ActivityPlan.Box(top: 181, width: 137, height: 54))
  }

  func testTheLongestTimeStaysLargeEnough() {
    for size in [small, middle, large] {
      let run = plan(.timed, .words(lines: 1), "30:00", on: size)
      XCTAssertGreaterThanOrEqual(run.count.size, size.at(46, 58))
      let disc = run.disc?.across(at: run.count.top + run.count.size * 0.15) ?? 0
      XCTAssertLessThanOrEqual(wide("30:00")(run.count.size), disc, "inside the disc")
      XCTAssertLessThanOrEqual(wide("30:00")(run.count.size), size.width - 20, "and off the screen's sides")
    }
  }

  func testTheDiscGivesWayToALongName() {
    let marching = plan(.reps, .button, "12", words: 61)
    XCTAssertEqual(marching.top, 67)
    XCTAssertEqual(marching.button?.height, 44)
    XCTAssertGreaterThanOrEqual(marching.count.size, 60)
  }

  /** Where the words at the top end at their most: three lines of a name and "Written by AI", or one of
      each and the iPhone's being away. A rest has its one word, and that. */
  private func wordsEnd(
    _ kind: ActivityPlan.Kind, _ foot: ActivityPlan.Foot, on size: WristSize
  ) -> Double {
    if kind == .rest { return foot == .button ? size.at(40, 50) : size.at(25, 32) }
    return kind == .timed && foot == .button ? size.at(54, 66) : size.at(75, 90)
  }

  /** Every kind, each with the count that is hardest on it, and room for the heart rate. */
  func testNothingTouchesAnythingInTheWorstOfThem() {
    let hard: [(ActivityPlan.Kind, ActivityPlan.Foot, String)] = [
      (.reps, .button, "100"), (.timed, .words(lines: 1), "30:00"), (.timed, .button, "30:00"),
      (.rest, .words(lines: 1), "5:00"), (.rest, .words(lines: 3), "5:00"), (.rest, .button, "5:00"),
    ]
    for size in [small, middle, large] {
      for (kind, foot, count) in hard {
        let end = wordsEnd(kind, foot, on: size)
        let made = plan(kind, foot, count, words: end, on: size)
        let said = "\(kind) \(foot) at \(size.width)"
        XCTAssertGreaterThanOrEqual(made.top, end + 6, said)
        XCTAssertGreaterThanOrEqual(made.heart - size.at(7, 8.5), made.disc?.top ?? made.top, said)
        XCTAssertGreaterThanOrEqual(made.count.top, made.heart + size.at(7, 8.5), said)
        XCTAssertGreaterThanOrEqual(made.count.size, size.at(46, 58), said)
        if let button = made.button {
          XCTAssertLessThanOrEqual(made.count.end, button.top - 4, said)
          XCTAssertLessThanOrEqual(button.end, size.height - 6, said)
          XCTAssertGreaterThanOrEqual(button.height, 44, said)
        } else {
          let lines = Double(kind == .rest && foot == .words(lines: 3) ? 3 : 1)
          XCTAssertLessThanOrEqual(made.words + lines * size.at(17, 21.5), size.height - 6, said)
        }
      }
    }
  }

  func testWordsGrowByFourTenthsAtMost() {
    XCTAssertEqual(WristSize(width: 162, height: 197, grown: 3).words(17, 20), 23.8, accuracy: 0.01)
    XCTAssertEqual(WristSize(width: 162, height: 197, grown: 0.5).words(17, 20), 17)
    XCTAssertEqual(large.at(17, 20), 20)
  }
}

final class NameLinesTests: XCTestCase {
  /** Ten points a character: 9 beside the clock, 14 on a line of its own. */
  private func lines(_ name: String) -> [String] {
    NameLines(name, first: 90, rest: 140) { Double($0.count) * 10 }.lines
  }

  func testTheFirstLineStandsBesideTheClock() {
    XCTAssertEqual(lines("Plank"), ["Plank"])
    XCTAssertEqual(lines("Marching on the spot"), ["Marching", "on the spot"])
    XCTAssertEqual(
      lines("Marching on the spot with arm swings"), ["Marching", "on the spot", "with arm…"])
  }

  func testAWordTooWideForItGoesUnderTheClock() {
    XCTAssertEqual(lines("Mountain-climb"), ["", "Mountain-climb"])
    XCTAssertEqual(lines("Side Mountain-climb"), ["Side", "Mountain-climb"])
  }

  func testAWordWiderThanTheScreenIsCut() {
    XCTAssertEqual(lines("Supercalifragilistic"), ["Supercal…"])
  }

  func testFewerLinesWhereThereIsLessRoom() {
    XCTAssertEqual(NameLines.most(grown: 1, isAway: false), 3)
    XCTAssertEqual(NameLines.most(grown: 1.4, isAway: false), 2)
    XCTAssertEqual(NameLines.most(grown: 1, isAway: true), 1)
    let one = NameLines("Marching on the spot", most: 1, first: 90, rest: 140) {
      Double($0.count) * 10
    }
    XCTAssertEqual(one.lines, ["Marching…"])
  }

  func testNoLineIsWiderThanItsRoom() {
    for name in ["A b c d e f g h i j k l m n o p q r s t u v w x y z", "Dumbbell bench-supported row"] {
      let made = lines(name)
      XCTAssertLessThanOrEqual(made.count, 3)
      XCTAssertLessThanOrEqual(made[0].count, 9)
      XCTAssertTrue(made.dropFirst().allSatisfy { $0.count <= 14 }, name)
    }
  }
}
