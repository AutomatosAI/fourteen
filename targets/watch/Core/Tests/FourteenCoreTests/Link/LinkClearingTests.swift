// What is cleared, and that it is cleared before anything is shown, answered or sent (PRD-009 US-909).

import XCTest

@testable import FourteenCore

@MainActor
final class LinkClearingTests: XCTestCase {
  private func kept(facts: [String] = [], mine: StateBody? = nil) -> SmallState {
    SmallState(mark: Bench.tom, hasNote: true, facts: facts, mine: mine)
  }

  func testNothingIsShownBeforeTheLastContextIsRead() async throws {
    let bench = Bench()
    try bench.keep(kept())
    bench.wire.context = [try bench.phone(.clear, mark: nil)]
    let desk = bench.desk()
    desk.start()
    XCTAssertNil(desk.state)
    XCTAssertFalse(desk.change { state, _, _ in LinkTook(state: state) })
    bench.wire.hears(.opened)
    XCTAssertNil(desk.state?.mark)
    XCTAssertEqual(desk.state?.isShown, false)
    XCTAssertNil(bench.store.text)
  }

  func testNothingIsShownWhenTheSessionWillNotOpenAndItIsTriedAgain() async throws {
    let bench = Bench()
    try bench.keep(kept())
    let desk = bench.desk()
    desk.start()
    bench.wire.hears(.notOpened)
    XCTAssertNil(desk.state)
    bench.passes(2_000)
    XCTAssertEqual(bench.wire.opens, 2)
    for _ in 0..<10 {
      bench.wire.hears(.notOpened)
      bench.passes(2_000)
    }
    XCTAssertEqual(bench.wire.opens, 6)
    XCTAssertNil(desk.state)
    desk.front()
    XCTAssertEqual(bench.wire.opens, 7)
    bench.wire.hears(.opened)
    XCTAssertEqual(desk.state?.mark, Bench.tom)
  }

  func testAContextLeftByARunCutShortIsEmptiedAtTheNextStart() async throws {
    let bench = Bench()
    let desk = bench.desk()
    desk.start()
    bench.wire.hears(.opened)
    XCTAssertEqual(bench.wire.contexts, [[]])
  }

  func testASignOutTakesEverythingAndWhatWasOnItsWay() async throws {
    let bench = Bench()
    let fact = try bench.fact()
    try bench.keep(kept(facts: [fact], mine: bench.state()))
    let desk = bench.desk()
    var ended = 0
    desk.endWorkout = { ended += 1 }
    desk.start()
    bench.wire.hears(.opened)
    XCTAssertEqual(bench.wire.factsGoing, [fact])
    XCTAssertEqual(bench.face.text, "a week")
    bench.wire.hears(.context([try bench.phone(.clear, mark: nil)]))
    XCTAssertEqual(desk.state, SmallState())
    XCTAssertNil(bench.store.text)
    XCTAssertNil(bench.face.text)
    XCTAssertEqual(bench.wire.factsGoing, [])
    XCTAssertEqual(ended, 1)
  }

  func testItIsWrittenAndOffTheFaceBeforeAnythingIsSent() async throws {
    let bench = Bench()
    try bench.keep(kept())
    let desk = bench.desk()
    desk.start()
    bench.wire.hears(.opened)
    let sent = bench.wire.contexts.count
    bench.store.onWrite = { XCTAssertEqual(bench.wire.contexts.count, sent) }
    bench.face.onWrite = { XCTAssertEqual(bench.wire.contexts.count, sent) }
    bench.wire.hears(.context([try bench.phone(Bench.note(), mark: Bench.ana)]))
    XCTAssertGreaterThan(bench.wire.contexts.count, sent)
  }

  func testAnEndedSessionKeepsTheFactsUnseenAndSendsNoneAtTheNextStart() async throws {
    let bench = Bench()
    let fact = try bench.fact()
    try bench.keep(kept(facts: [fact]))
    let desk = bench.desk()
    desk.start()
    bench.wire.hears(.opened)
    bench.wire.hears(.context([try bench.phone(.clear)]))
    XCTAssertEqual(desk.state?.facts, [fact])
    XCTAssertEqual(desk.state?.isShown, false)
    XCTAssertNil(bench.face.text)
    bench.wire.delivers()
    let again = bench.desk()
    again.start()
    bench.wire.hears(.opened)
    XCTAssertEqual(bench.wire.handed, [fact])
    XCTAssertEqual(again.state?.facts, [fact])
  }

  func testAClearWaitingWithTheAppClosedReachesTheFace() async throws {
    let bench = Bench()
    try bench.keep(kept())
    bench.face.text = "a week"
    bench.wire.context = [try bench.phone(.clear, mark: nil)]
    let desk = bench.desk()
    let waiting = Task { await desk.takeWhatIsWaiting() }
    while !bench.isWaitedFor { await Task.yield() }
    bench.wire.hears(.opened)
    bench.passes(250)
    while !bench.isWaitedFor { await Task.yield() }
    bench.passes(250)
    await waiting.value
    XCTAssertNil(bench.face.text)
    XCTAssertNil(bench.store.text)
  }

  func testWhatCannotBeWrittenIsTakenAwayRatherThanLeft() async throws {
    let bench = Bench()
    try bench.keep(kept(facts: [try bench.fact()]))
    let desk = bench.desk()
    desk.start()
    bench.wire.hears(.opened)
    bench.store.failing = 1
    bench.wire.hears(.context([try bench.phone(.clear)]))
    XCTAssertNil(bench.store.text)
  }

  func testSomeoneNewIsToldWhatThisWatchHoldsAlsoWhenItIsNothing() async throws {
    let bench = Bench()
    try bench.keep(kept())
    let desk = bench.desk()
    desk.start()
    bench.wire.hears(.opened)
    bench.wire.hears(.context([try bench.phone(Bench.note(), mark: Bench.ana)]))
    let last = bench.read(bench.wire.contexts.last ?? [])
    XCTAssertEqual(last.map(\.mark), [Bench.ana])
    XCTAssertEqual(last.map(\.body), [.held(HeldBody(workouts: []))])
  }

  func testWithNobodyHereTheWatchsOwnContextIsEmptied() async throws {
    let bench = Bench()
    try bench.keep(kept(mine: bench.state()))
    let desk = bench.desk()
    desk.start()
    bench.wire.hears(.opened)
    XCTAssertEqual(bench.wire.contexts.last?.count, 2)
    bench.wire.hears(.context([try bench.phone(.clear, mark: nil)]))
    XCTAssertEqual(bench.wire.contexts.last, [])
  }
}
