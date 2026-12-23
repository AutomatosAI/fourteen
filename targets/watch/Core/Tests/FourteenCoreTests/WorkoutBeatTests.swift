// What is felt in a workout and when (WorkoutBeat.swift), on a clock the test moves: the change of each
// step, the three light taps before a clock runs out, and nothing twice.

import XCTest

@testable import FourteenCore

@MainActor
final class WorkoutBeatTests: XCTestCase {
  private let start = MadeUp.now

  @MainActor
  private final class Wearer {
    let clock = MadeUpClock(at: MadeUp.now, in: MadeUp.lisbon)
    private(set) var felt: [String] = []
    private(set) var beat: WorkoutBeat!
    private(set) var reads: [Moment] = []
    var underway: Underway?

    init(following underway: Underway? = nil) {
      self.underway = underway
      beat = WorkoutBeat(clock: clock) { [weak self] in self?.feel($0) }
      beat.onStepOver = { [weak self] in self?.readTheClock() }
    }

    private func readTheClock() {
      reads.append(clock.now())
      act(.tick)
    }

    private func feel(_ haptic: WristHaptic) {
      felt.append("\((clock.now() - MadeUp.now) / 1_000) \(haptic.rawValue)")
    }

    func act(_ action: PlayerAction) {
      underway = underway?.after(action, at: clock.now())
      beat.follow(underway)
    }

    func begin() {
      underway = .starting(MadeUp.made, run: MadeUp.run, at: clock.now())
      beat.follow(underway)
    }

    func at(second: Moment) async { await clock.move(to: MadeUp.now + second * 1_000) }
  }

  func testAWholeWorkoutIsFeltWithoutLooking() async {
    let wearer = Wearer()
    wearer.begin()
    await wearer.at(second: 10)
    // squats done: a rest of 30, a plank of 40 and a rest of 20 follow by themselves
    wearer.act(.done(step: 0))
    await wearer.at(second: 200)
    wearer.act(.done(step: 4))
    await wearer.at(second: 300)
    XCTAssertEqual(
      wearer.felt,
      [
        "0 start", "10 directionDown", "37 click", "38 click", "39 click", "40 directionUp",
        "77 click", "78 click", "79 click", "80 directionDown", "97 click", "98 click", "99 click",
        "100 directionUp", "200 stop",
      ])
  }

  func testPausedNothingComesAndGoingOnTheRestOfTheCountDoes() async {
    let wearer = Wearer()
    wearer.begin()
    wearer.act(.done(step: 0))
    await wearer.at(second: 28)
    wearer.act(.pause)
    await wearer.at(second: 100)
    wearer.act(.resume)
    await wearer.at(second: 102)
    XCTAssertEqual(
      wearer.felt,
      ["0 start", "0 directionDown", "27 click", "28 click", "28 directionDown", "101 click", "102 directionUp"]
    )
  }

  func testOpenedAgainInTheMiddleItIsNotFeltAsAStart() async {
    let resting = Underway.starting(MadeUp.made, run: MadeUp.run, at: start)
      .after(.done(step: 0), at: start)
    let wearer = Wearer(following: resting)
    wearer.beat.wake(with: resting)
    await wearer.at(second: 27)
    XCTAssertEqual(wearer.felt, ["27 click"])
  }

  func testAWorkoutThatIsGoneIsFeltOnceAndThenNothing() async {
    let wearer = Wearer()
    wearer.begin()
    wearer.act(.done(step: 0))
    wearer.underway = nil
    wearer.beat.follow(nil)
    await wearer.at(second: 60)
    XCTAssertEqual(wearer.felt, ["0 start", "0 directionDown", "0 stop"])
  }

  func testTheSameWorkoutToldAgainIsFeltOnce() async {
    let wearer = Wearer()
    wearer.begin()
    wearer.beat.follow(wearer.underway)
    wearer.act(.done(step: 0))
    wearer.beat.follow(wearer.underway)
    await wearer.at(second: 27)
    XCTAssertEqual(wearer.felt, ["0 start", "0 directionDown", "27 click"])
  }

  func testOneThatWaitsIsLookedAtOnceMoreWhenItWasLeftTooLong() async {
    let wearer = Wearer()
    wearer.begin()
    await wearer.at(second: 4 * 60 * 60)
    XCTAssertEqual(wearer.reads, [start + 3 * MadeUp.hour + 1], "three hours after the last touch, once")
    let paused = Wearer()
    paused.begin()
    paused.act(.pause)
    await paused.at(second: 24 * 60 * 60)
    XCTAssertEqual(paused.reads.map { LocalDay.text(of: $0, in: MadeUp.lisbon) }, ["2027-02-02"])
    let before = paused.reads.first.map { LocalDay.text(of: $0 - 1, in: MadeUp.lisbon) }
    XCTAssertEqual(before, MadeUp.today, "at midnight, and not before")
  }

  func testTheWorkoutPutAwayInTheNightIsNotFelt() async {
    let wearer = Wearer()
    wearer.begin()
    await wearer.at(second: 3 * 60 * 60 + 1)
    wearer.beat.follow(nil)
    XCTAssertEqual(wearer.felt, ["0 start"])
  }
}
