// An Ask is answered or refused now, asked once, and never kept (watch standard W7.4).

import XCTest

@testable import FourteenCore

@MainActor
final class LinkAskTests: XCTestCase {
  private let pint = LinkAsk.pint(PintBody(group: "g-1"))
  private let done = LinkAsk.act(ActBody(run: Bench.run, action: .done, step: 0))

  private func opened(_ bench: Bench, _ state: SmallState? = nil) throws -> LinkDesk<SmallState> {
    try bench.keep(state ?? SmallState(mark: Bench.tom, hasNote: true))
    let desk = bench.desk()
    desk.start()
    bench.wire.hears(.opened)
    return desk
  }

  private func asked(_ bench: Bench, _ count: Int = 1) async {
    while bench.wire.asked.count < count { await Task.yield() }
  }

  private func answer(_ bench: Bench, _ result: AnswerBody.Result) throws -> [String] {
    [try bench.phone(.answer(AnswerBody(result: result)))]
  }

  func testRefusedAtOnceWhenTheIPhoneIsAwayAndNothingOfItIsKept() async throws {
    let bench = Bench()
    let desk = try opened(bench)
    bench.wire.isNear = false
    let before = (bench.store.text, bench.wire.contexts.count)
    for ask in [pint, done] {
      let came = await desk.ask(ask)
      XCTAssertEqual(came, .away)
    }
    bench.wire.isNear = true
    bench.wire.hears(.near)
    desk.front()
    XCTAssertEqual(bench.wire.asked, [])
    XCTAssertEqual(bench.wire.handed, [])
    XCTAssertEqual(bench.wire.said, [])
    XCTAssertEqual(bench.wire.contexts.count, before.1)
    XCTAssertFalse(bench.store.text?.contains("pint") ?? false)
  }

  func testNoAskIsInTheStoreTheContextOrTheQueueWhileItWaits() async throws {
    let bench = Bench()
    let desk = try opened(bench)
    let kept = bench.store.text
    let waiting = Task { await desk.ask(pint) }
    await asked(bench)
    XCTAssertEqual(bench.store.text, kept)
    XCTAssertEqual(bench.wire.handed, [])
    let kinds = bench.wire.contexts.flatMap { bench.read($0) }.map(\.body.kind)
    XCTAssertFalse(kinds.contains(.pint))
    bench.wire.waiting[0](try answer(bench, .done))
    let came = await waiting.value
    XCTAssertEqual(came, .answered(.done))
  }

  func testStillTryingAfterFiveSecondsAndSilentAfterTwenty() async throws {
    let bench = Bench()
    let desk = try opened(bench)
    let waiting = Task { await desk.ask(pint) }
    await asked(bench)
    XCTAssertFalse(desk.isStillTrying)
    bench.passes(5_000)
    XCTAssertTrue(desk.isStillTrying)
    bench.passes(15_000)
    let came = await waiting.value
    XCTAssertEqual(came, .silent)
    XCTAssertFalse(desk.isStillTrying)
    // the answer comes after all: too late to be told, and nothing is asked again
    bench.wire.waiting[0](try answer(bench, .done))
    XCTAssertEqual(bench.wire.asked.count, 1)
  }

  func testAFailureIsAwayOnlyWhenTheIPhoneIsAway() async throws {
    let bench = Bench()
    let desk = try opened(bench)
    let near = Task { await desk.ask(pint) }
    await asked(bench)
    bench.wire.waiting[0](nil)
    let first = await near.value
    XCTAssertEqual(first, .silent)
    let gone = Task { await desk.ask(pint) }
    await asked(bench, 2)
    bench.wire.isNear = false
    bench.wire.waiting[1](nil)
    let second = await gone.value
    XCTAssertEqual(second, .away)
  }

  func testTheSamePressIsNotSentTwiceWhileItWaits() async throws {
    let bench = Bench()
    let desk = try opened(bench)
    let first = Task { await desk.ask(pint) }
    await asked(bench)
    let second = await desk.ask(pint)
    XCTAssertEqual(second, .alreadyAsked)
    XCTAssertEqual(bench.wire.asked.count, 1)
    bench.wire.waiting[0](try answer(bench, .refused))
    let came = await first.value
    XCTAssertEqual(came, .answered(.refused))
  }

  func testAReplyThatCannotBeReadIsUnread() async throws {
    let bench = Bench()
    let desk = try opened(bench)
    let waiting = Task { await desk.ask(done) }
    await asked(bench)
    bench.wire.waiting[0](["{}"])
    let came = await waiting.value
    XCTAssertEqual(came, .answered(.unread))
  }

  func testNothingIsAskedForSomebodyWhoIsGone() async throws {
    let bench = Bench()
    let desk = try opened(bench)
    let waiting = Task { await desk.ask(pint) }
    await asked(bench)
    bench.wire.hears(.context([try bench.phone(.clear, mark: nil)]))
    bench.wire.waiting[0](try answer(bench, .done))
    let came = await waiting.value
    XCTAssertEqual(came, .answered(.signedOut))
    let after = await desk.ask(pint)
    XCTAssertEqual(after, .answered(.signedOut))
    XCTAssertEqual(bench.wire.asked.count, 1)
  }

  func testAPressThatMayHaveBeenDoneIsNeverSaidNotToHaveBeen() async {
    XCTAssertFalse(LinkWords.pint(.silent).plain.contains("Nothing was sent"))
    XCTAssertEqual(LinkWords.pint(.away).plain, "Your iPhone isn’t near. Nothing was sent.")
    XCTAssertNil(LinkWords.act(.answered(.done)))
    for result in AnswerBody.Result.allCases where result != .done {
      XCTAssertTrue(LinkWords.pint(.answered(result)).plain.contains("Nothing was sent"))
    }
  }
}
