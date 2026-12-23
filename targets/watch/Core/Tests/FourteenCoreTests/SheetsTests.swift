// The one sheet over the pages (Sheets.swift): what comes up by itself is had once the person has closed
// it, and only then, and nothing is shown while the last one is still on its way off the screen.

import XCTest

@testable import FourteenCore

final class SheetsTests: XCTestCase {
  private let over = ComesUp.ended(Finishing(run: MadeUp.run, end: .counts(minutes: 25)))
  private let health = ComesUp.askHealth(run: MadeUp.otherRun)

  private func isSeen(_ one: ComesUp, in sheets: Sheets) -> Bool { sheets.seen.having(one) == sheets.seen }

  func testWhatIsDueComesUpAndIsHadOnceItIsClosed() {
    let up = Sheets().showing(over)
    XCTAssertEqual(up.shown, .up(over))
    XCTAssertFalse(isSeen(over, in: up))
    let closed = up.closing(.up(over))
    XCTAssertNil(closed.shown)
    XCTAssertTrue(isSeen(over, in: closed))
  }

  // It was closed at once, and the new one with it: the system says the first is gone after the second is up.
  func testOneThatTakesItsPlaceIsNotHadWithIt() {
    let two = Sheets().showing(health).showing(over)
    XCTAssertEqual(two.shown, .up(over))
    let after = two.gone()
    XCTAssertEqual(after.shown, .up(over), "the first one being gone closes nothing")
    XCTAssertEqual(after.seen, Seen(), "nobody has closed either")
    XCTAssertEqual(after.closing(.up(health)), after, "nor does a late word of the first")
  }

  func testOneNoLongerDueGoesAndIsNotHad() {
    let gone = Sheets().showing(health).showing(nil)
    XCTAssertNil(gone.shown)
    XCTAssertFalse(isSeen(health, in: gone))
    XCTAssertFalse(gone.isLeaving)
  }

  func testWhatIsDueWaitsForWhatThePersonOpened() {
    let asking = Sheets().opening(.pint).showing(over)
    XCTAssertEqual(asking.shown, .pint)
    let closed = asking.closing(.pint).showing(over)
    XCTAssertNil(closed.shown, "the last one is still on its way out")
    XCTAssertEqual(closed.gone().shown, .up(over))
  }

  func testAnAnswerIsShownOnceTheQuestionIsOffTheScreen() {
    let refused = Sheets().opening(.finish).closing(.finish).opening(.said(Words.notHere))
    XCTAssertNil(refused.shown)
    XCTAssertEqual(refused.gone().shown, .said(Words.notHere))
  }

  func testInPlaceOfOneThatCameUpItComesUpAgain() {
    let said = Sheets().showing(over).opening(.said(Words.notHere))
    XCTAssertEqual(said.shown, .said(Words.notHere))
    XCTAssertFalse(isSeen(over, in: said))
    XCTAssertEqual(said.closing(.said(Words.notHere)).gone().showing(over).shown, .up(over))
  }
}
