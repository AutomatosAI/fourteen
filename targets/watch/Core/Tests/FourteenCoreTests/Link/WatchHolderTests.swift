// The watch put together (WatchHolder.swift), on one clock that is moved by hand: the real Wrist, the
// real link and the real session over a wire, a store and an Apple Health that are made up. What is held
// here is what no part alone can: that the session, the haptics and the iPhone are all told of the one
// workout there is, whatever changed it.

import XCTest

@testable import FourteenCore

@MainActor
private final class Watch {
  let clock = MadeUpClock(at: MadeUp.now, in: MadeUp.lisbon)
  let wire = FakeWire()
  let store = MemoryShelf()
  let face = MemoryShelf()
  let health: MadeUpHealth
  let runner: WorkoutRunner
  let holder: WatchHolder
  let felt: Felt

  final class Felt {
    var all: [WristHaptic] = []
  }

  init(kept: Wrist = .nobody, leave: HealthLeave = .given) throws {
    let clock = self.clock
    let felt = Felt()
    let health = MadeUpHealth(leave: leave)
    self.health = health
    self.felt = felt
    runner = WorkoutRunner(door: health, clock: clock, lost: MadeUpLostRun()) { felt.all += [$0] }
    var ids = 0
    let tools = LinkTools(
      now: { clock.now() }, zone: { MadeUp.lisbon },
      newId: {
        ids += 1
        return "made-here-\(String(format: "%010d", ids))"
      },
      later: { wait, work in
        let end = clock.now() + wait
        Task { @MainActor in
          try? await clock.wait(until: end)
          work()
        }
      },
      log: { _ in })
    store.text = kept == .nobody ? nil : try kept.text()
    holder = WatchHolder(
      link: WatchLink(port: LinkPort(wire: wire, tools: tools), store: store, face: face),
      workout: runner)
  }

  /** The app is started, and the system has opened its session with the iPhone. */
  func opened() async -> Watch {
    holder.start()
    wire.hears(.opened)
    await settled()
    return self
  }

  func settled() async {
    await clock.rest()
    await holder.session.settled()
    await clock.rest()
  }

  func at(second: Moment) async {
    await clock.move(to: MadeUp.now + second * 1_000)
    await settled()
  }

  func hears(_ body: LinkBody, mark: String? = MadeUp.tom) async throws {
    wire.hears(.said([try MadeUp.text(body, mark: mark, at: clock.now())], reply: nil))
    await settled()
  }

  func hears(context bodies: [LinkBody], mark: String? = MadeUp.tom) async throws {
    let texts = try bodies.map { try MadeUp.text($0, mark: mark, at: clock.now()) }
    wire.hears(.context(texts))
    await settled()
  }

  var underway: Underway? { holder.link.state?.underway }
  var calls: [MadeUpHealth.Call] { Array(health.calls.drop { $0 == .recover }) }
  var opens: Int { health.calls.filter { if case .open = $0 { return true } else { return false } }.count }
  /** What the iPhone was told of finished workouts. */
  var finishes: [FinishedBody] {
    wire.handed.compactMap {
      guard case .message(let message) = LinkMessage.read($0, from: .watch),
        case .finished(let body) = message.body
      else { return nil }
      return body
    }
  }
}

@MainActor
final class WatchHolderTests: XCTestCase {
  private let open = MadeUpHealth.Call.open(WorkoutActivity(.strength))

  func testAWorkoutFromStartToFinishWithTheWristDown() async throws {
    let watch = try await Watch(kept: MadeUp.wrist()).opened()
    XCTAssertTrue(watch.holder.start(MadeUp.legs))
    await watch.settled()
    XCTAssertEqual(watch.calls, [open, .record(from: MadeUp.now)])
    let words = await watch.holder.tap(.done(step: 0))
    XCTAssertNil(words)
    // the rest of 30, the plank of 40 and the rest of 20 end by themselves
    await watch.at(second: 91)
    XCTAssertEqual(watch.underway?.player.index, 4)
    XCTAssertEqual(watch.holder.showing(at: watch.holder.now).screen?.step.ofMove?.move.name, "Lunges")
    await watch.at(second: 25 * 60)
    _ = await watch.holder.tap(.finish)
    await watch.settled()
    let record = WorkoutRecord(endedAt: MadeUp.now + 25 * MadeUp.minute, minutes: 25, type: .strength)
    XCTAssertEqual(watch.calls.last, .save(record))
    XCTAssertEqual(watch.finishes.map(\.saved), [true])
    XCTAssertEqual(watch.felt.all.first, .start)
    XCTAssertEqual(watch.felt.all.last, .stop)
    XCTAssertEqual(watch.felt.all.filter { $0 == .click }.count, 9, "three before each clock ran out")
    XCTAssertNotNil(watch.holder.showing(at: watch.holder.now).pages)
  }

  func testNothingRunsBeforeAWaitingSignOutHasBeenRead() async throws {
    let watch = try Watch(kept: MadeUp.training())
    watch.wire.context = [try MadeUp.text(.clear, mark: nil)]
    watch.holder.start()
    await watch.settled()
    XCTAssertEqual(watch.holder.showing(at: MadeUp.now), .openIPhone)
    XCTAssertEqual(watch.health.calls, [])
    watch.wire.hears(.opened)
    await watch.settled()
    XCTAssertEqual(watch.health.calls, [.recover])
    XCTAssertEqual(watch.felt.all, [])
    XCTAssertEqual(watch.holder.showing(at: MadeUp.now), .openIPhone)
  }

  func testAClearEndsTheWorkoutUnsavedAndUntold() async throws {
    let watch = try await Watch(kept: MadeUp.wrist()).opened()
    XCTAssertTrue(watch.holder.start(MadeUp.legs))
    await watch.at(second: 25 * 60)
    try await watch.hears(context: [.clear], mark: nil)
    XCTAssertEqual(watch.calls, [open, .record(from: MadeUp.now), .drop])
    XCTAssertEqual(watch.finishes, [])
    XCTAssertNil(watch.holder.session.state.open)
  }

  func testAnotherStartedInItsPlaceHasASessionOfItsOwn() async throws {
    let watch = try await Watch(kept: MadeUp.wrist()).opened()
    XCTAssertTrue(watch.holder.start(MadeUp.legs))
    await watch.at(second: 60)
    XCTAssertEqual(watch.holder.startAsks, [.inPlaceOf(try XCTUnwrap(watch.underway))])
    XCTAssertTrue(watch.holder.start(MadeUp.arms))
    await watch.settled()
    XCTAssertEqual(watch.opens, 2)
    XCTAssertEqual(watch.holder.session.state.open?.run, watch.underway?.run)
    XCTAssertEqual(watch.finishes, [], "one put away before its end is not told")
  }

  func testTheIPhonesWorkoutHasASessionAndIsNotThisWatchsToTell() async throws {
    let watch = try await Watch(kept: MadeUp.wrist()).opened()
    watch.holder.phoneAsked(WorkoutActivity(.strength))
    await watch.settled()
    try await watch.hears(MadeUp.state(MadeUp.player()))
    XCTAssertEqual(watch.calls, [open, .record(from: MadeUp.now)], "one session, asked for and claimed")
    await watch.at(second: 25 * 60)
    let over = MadeUp.player().after(.finish, at: watch.clock.now())
    try await watch.hears(MadeUp.state(over, rev: 1))
    XCTAssertEqual(watch.calls.count, 3)
    guard case .save = watch.calls.last else { return XCTFail("not saved") }
    XCTAssertEqual(watch.finishes, [])
  }

  func testThePhonesPutAwayEndsItHere() async throws {
    let watch = try await Watch(kept: MadeUp.wrist()).opened()
    try await watch.hears(MadeUp.state(MadeUp.player()))
    await watch.at(second: 60)
    try await watch.hears(context: [.note(MadeUp.note())])
    XCTAssertNil(watch.underway)
    XCTAssertEqual(watch.calls.last, .drop)
    XCTAssertEqual(watch.felt.all, [.start, .stop])
  }

  func testAFinishNotToldBeforeTheAppEndedIsToldAtTheNextStart() async throws {
    let end = MadeUp.now + 25 * MadeUp.minute
    let training = try MadeUp.training()
    let finished = try XCTUnwrap(training.tapped(.finish, at: end, in: MadeUp.lisbon).heard).wrist
    let watch = try Watch(kept: finished)
    await watch.clock.move(to: end + 1_000)
    _ = await watch.opened()
    XCTAssertEqual(watch.finishes.map(\.saved), [false])
    let again = try Watch(kept: Wrist.read(watch.store.text))
    await again.clock.move(to: end + 2_000)
    _ = await again.opened()
    XCTAssertEqual(again.finishes.count, 1, "the same fact, which the iPhone has not named yet")
    XCTAssertEqual(again.holder.link.state?.facts.count, 1)
  }

  func testAskedOfTheIPhoneOrRefusedNow() async throws {
    let watch = try await Watch(kept: MadeUp.wrist()).opened()
    try await watch.hears(MadeUp.state(MadeUp.player()))
    watch.wire.isNear = false
    let away = await watch.holder.tap(.pause)
    XCTAssertEqual(away, LinkWords.act(.away))
    XCTAssertEqual(watch.felt.all, [.start, .failure])
    let pint = await watch.holder.pint()
    XCTAssertEqual(pint, LinkWords.pint(.away))
    XCTAssertEqual(watch.wire.asked, [])
    watch.wire.hears(.near)
    XCTAssertEqual(watch.holder.showing(at: MadeUp.now).screen?.canCarryOn, true)
    XCTAssertTrue(watch.holder.carryOnHere())
    XCTAssertEqual(watch.underway?.isMine, true)
    XCTAssertEqual(watch.opens, 1, "the session goes on as it was")
  }

  /** A key that would only be refused is no key: the workout is carried on here, and then it is done. */
  func testAPressOutOfReachCarriesTheWorkoutOnHere() async throws {
    let watch = try await Watch(kept: MadeUp.wrist()).opened()
    try await watch.hears(MadeUp.state(MadeUp.player()))
    watch.wire.isNear = false
    watch.wire.hears(.near)
    let said = await watch.holder.press(.done(step: 0))
    XCTAssertNil(said)
    XCTAssertEqual(watch.underway?.isMine, true)
    XCTAssertEqual(watch.underway?.player.index, 1)
    XCTAssertEqual(watch.wire.asked, [])
  }

  func testTheEndIsSaidWithWhatAppleHealthMadeOfIt() async throws {
    let watch = try await Watch(kept: MadeUp.training()).opened()
    await watch.clock.move(to: MadeUp.now + 25 * MadeUp.minute)
    let run = MadeUp.run
    XCTAssertNil(watch.holder.finishing(at: watch.holder.now))
    _ = await watch.holder.press(.finish)
    XCTAssertEqual(watch.holder.finishing(at: watch.holder.now)?.end, .counts(minutes: 25))
    await watch.settled()
    XCTAssertEqual(watch.holder.isSaved(run), true)
    XCTAssertNil(watch.holder.isSaved(MadeUp.otherRun))
    let again = try Watch(kept: Wrist.read(watch.store.text))
    await again.clock.move(to: watch.holder.now + MadeUp.minute)
    _ = await again.opened()
    XCTAssertNotNil(again.holder.finishing(at: again.holder.now), "it is still news")
    XCTAssertEqual(again.holder.isSaved(run), true, "and still saved, in an app started again")
  }

  func testAFinishOfTheIPhonesIsStillSavedInAnAppStartedAgain() async throws {
    let watch = try await Watch(kept: MadeUp.wrist()).opened()
    try await watch.hears(MadeUp.state(MadeUp.player()))
    await watch.at(second: 25 * 60)
    let over = MadeUp.player().after(.finish, at: watch.clock.now())
    try await watch.hears(MadeUp.state(over, rev: 1))
    XCTAssertEqual(watch.holder.isSaved(MadeUp.run), true)
    let again = try Watch(kept: Wrist.read(watch.store.text))
    await again.clock.move(to: watch.holder.now + MadeUp.minute)
    _ = await again.opened()
    XCTAssertEqual(again.holder.isSaved(MadeUp.run), true)
    XCTAssertEqual(again.finishes, [], "the iPhone's own to tell")
  }

  func testAWorkoutLeftAloneEndsItsSessionWithNobodyLooking() async throws {
    let watch = try await Watch(kept: MadeUp.wrist()).opened()
    XCTAssertTrue(watch.holder.start(MadeUp.legs))
    await watch.at(second: 3 * 60 * 60 + 1)
    XCTAssertNil(watch.underway)
    XCTAssertEqual(watch.calls, [open, .record(from: MadeUp.now), .drop])
    XCTAssertEqual(watch.felt.all, [.start])
    XCTAssertEqual(watch.finishes, [])
  }

  func testStartAsksForAppleHealthOnce() async throws {
    let watch = try await Watch(kept: MadeUp.wrist(), leave: .notAsked).opened()
    XCTAssertEqual(watch.holder.startAsks, [.health])
    let answer = await watch.holder.session.ask()
    XCTAssertEqual(answer, .given)
    XCTAssertEqual(watch.holder.startAsks, [])
    XCTAssertTrue(watch.holder.answerDry(.dry))
    XCTAssertFalse(watch.holder.answerDry(.dry), "it is not asked twice")
  }
}
