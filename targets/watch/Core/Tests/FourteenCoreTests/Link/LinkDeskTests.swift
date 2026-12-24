// What crosses from the watch and when: facts, its own context, the workout and the files that come.

import XCTest

@testable import FourteenCore

@MainActor
final class LinkDeskTests: XCTestCase {
  private func opened(_ bench: Bench, _ state: SmallState) throws -> LinkDesk<SmallState> {
    try bench.keep(state)
    let desk = bench.desk()
    desk.start()
    bench.wire.hears(.opened)
    return desk
  }

  private let here = SmallState(mark: Bench.tom, hasNote: true)

  func testAFactIsInTheStoreBeforeItIsSentAndStaysUntilItIsForgotten() async throws {
    let bench = Bench()
    let desk = try opened(bench, here)
    let fact = try bench.fact()
    bench.store.onWrite = { XCTAssertEqual(bench.wire.handed, []) }
    desk.change { state, _, _ in
      var next = state
      next.facts += [fact]
      return LinkTook(state: next, work: [.sendFacts([fact])])
    }
    XCTAssertEqual(bench.wire.handed, [fact])
    XCTAssertEqual(SmallState.read(bench.store.text).facts, [fact])
    bench.wire.delivers()
    XCTAssertEqual(SmallState.read(bench.store.text).facts, [fact])
  }

  func testAFactTheSystemStillHasIsNotHandedOverTwice() async throws {
    let bench = Bench()
    let fact = try bench.fact()
    var state = here
    state.facts = [fact]
    let desk = try opened(bench, state)
    XCTAssertEqual(bench.wire.handed, [fact])
    desk.change { state, _, _ in LinkTook(state: state, work: [.sendFacts([fact])]) }
    XCTAssertEqual(bench.wire.handed, [fact])
    bench.wire.delivers()
    desk.change { state, _, _ in LinkTook(state: state, work: [.sendFacts([fact])]) }
    XCTAssertEqual(bench.wire.handed, [fact, fact])
  }

  func testOnlyThisPersonsFactsGoIntoTheQueue() async throws {
    let bench = Bench()
    let desk = try opened(bench, here)
    let other = try bench.fact(mark: Bench.ana)
    let pint = LinkMessage(
      id: bench.newId(), mark: Bench.tom, at: bench.now, body: .pint(PintBody(group: "g-1")))
    let ask = try XCTUnwrap(pint.text(from: .watch))
    desk.change { state, _, _ in LinkTook(state: state, work: [.sendFacts([other, ask, "{}"])]) }
    XCTAssertEqual(bench.wire.handed, [])
  }

  func testTheWorkoutGoesNowOrNotAtAllAndIsInTheContext() async throws {
    let bench = Bench()
    var state = here
    state.mine = bench.state()
    let desk = try opened(bench, state)
    let context = bench.read(bench.wire.contexts.last ?? [])
    XCTAssertEqual(context.map(\.body.kind), [.held, .state])
    desk.change { state, _, _ in LinkTook(state: state, work: [.sendState]) }
    XCTAssertEqual(bench.read(bench.wire.said).map(\.body.kind), [.state])
    bench.wire.isNear = false
    desk.change { state, _, _ in LinkTook(state: state, work: [.sendState]) }
    XCTAssertEqual(bench.wire.said.count, 1)
    XCTAssertEqual(bench.wire.asked, [])
  }

  func testAContextTheSystemWouldNotTakeIsHandedOverAgain() async throws {
    let bench = Bench()
    let desk = try opened(bench, here)
    let count = bench.wire.contexts.count
    bench.wire.takesContext = false
    desk.change { state, _, _ in LinkTook(state: state, work: [.renewContext]) }
    XCTAssertEqual(bench.wire.contexts.count, count)
    bench.wire.takesContext = true
    bench.wire.hears(.near)
    XCTAssertEqual(bench.wire.contexts.count, count + 1)
    bench.wire.hears(.near)
    XCTAssertEqual(bench.wire.contexts.count, count + 1)
  }

  func testAFileThatOvertookItsNoteIsReadAfterIt() async throws {
    let bench = Bench()
    let desk = try opened(bench, here)
    bench.wire.context = [try bench.phone(Bench.note(), mark: Bench.ana)]
    let made = WorkoutBody(
      itemId: nil, type: .strength, writer: nil, programme: nil, workout: Bench.workout)
    let id = "workout-000000000legs"
    bench.wire.hears(.file(try bench.phone(.workout(made), mark: Bench.ana, id: id)))
    XCTAssertEqual(desk.state?.mark, Bench.ana)
    XCTAssertEqual(desk.state?.held, [id])
    let last = bench.read(bench.wire.contexts.last ?? [])
    XCTAssertEqual(last.map(\.body), [.held(HeldBody(workouts: [id]))])
  }

  func testAFileThatWasNotKeptIsSaidToo() async throws {
    let bench = Bench()
    let desk = try opened(bench, here)
    let count = bench.wire.contexts.count
    bench.wire.hears(.file(""))
    XCTAssertEqual(desk.state?.held, [])
    XCTAssertEqual(bench.wire.contexts.count, count + 1)
    XCTAssertEqual(bench.logged, [nil])
  }

  func testWhatWaitsForAReplyAndIsNoAskGetsAnEmptyOneAtOnce() async throws {
    let bench = Bench()
    _ = try opened(bench, here)
    var replies: [[String]] = []
    bench.wire.hears(.said([try bench.phone(.state(bench.state()))], reply: { replies += [$0] }))
    XCTAssertEqual(replies, [[]])
  }

  func testAnActIsAnsweredWithTheWorkoutAsItIs() async throws {
    let bench = Bench()
    var state = here
    state.mine = bench.state()
    _ = try opened(bench, state)
    let act = LinkBody.act(ActBody(run: Bench.run, action: .pause, step: nil))
    var reply: [String] = []
    bench.wire.hears(.said([try bench.phone(act)], reply: { reply = $0 }))
    XCTAssertEqual(
      bench.read(reply).map(\.body), [.answer(AnswerBody(result: .done)), .state(bench.state())])
  }

  func testOfOneDroppedTheKindAloneIsLogged() async throws {
    let bench = Bench()
    let desk = try opened(bench, here)
    let good = try bench.phone(Bench.note())
    bench.wire.hears(.context([good.replacingOccurrences(of: "\"v\":1", with: "\"v\":2")]))
    bench.wire.hears(.said(["{\"kind\":\"secret\"}"], reply: nil))
    XCTAssertEqual(bench.logged, [.note, nil])
    XCTAssertEqual(desk.state?.mark, Bench.tom)
  }

  func testGivingWayIsSaidOnce() async throws {
    let bench = Bench()
    let desk = try opened(bench, here)
    desk.change { state, _, _ in LinkTook(state: state, work: [.sayItGaveWay]) }
    XCTAssertTrue(desk.gaveWay)
    desk.seenItGaveWay()
    XCTAssertFalse(desk.gaveWay)
  }
}
