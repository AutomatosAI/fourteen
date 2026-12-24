// The watch's workout session over a made-up Apple Health (SessionKeeper.swift): the whole of a workout,
// refused, paused, thrown away, taken by another app, cleared, started from the iPhone, and ended by the
// system in the middle; and that the heart rate is shown and nothing more.

import XCTest

@testable import FourteenCore

@MainActor
private final class Rig {
  let health: MadeUpHealth
  let clock = MadeUpClock(at: MadeUp.now)
  let lost: MadeUpLostRun
  let keeper: SessionKeeper
  private(set) var closed: [String] = []

  init(leave: HealthLeave = .given, lost run: String? = nil) {
    health = MadeUpHealth(leave: leave)
    lost = MadeUpLostRun(run)
    keeper = SessionKeeper(door: health, clock: clock, lost: lost)
    keeper.onClosed = { [weak self] run, saved in self?.closed.append("\(run) \(saved)") }
  }

  func woken(with underway: Underway? = nil) async -> Rig {
    await keeper.wake(with: underway)
    await keeper.settled()
    return self
  }

  func follow(_ underway: Underway?) async {
    keeper.follow(underway)
    await keeper.settled()
  }

  /** What it was asked to do since the app was opened. */
  var calls: [MadeUpHealth.Call] { Array(health.calls.drop { $0 == .recover }) }
}

@MainActor
final class SessionKeeperTests: XCTestCase {
  private let start = MadeUp.now
  private var open: MadeUpHealth.Call { .open(WorkoutActivity(.strength)) }
  private var record: MadeUpHealth.Call { .record(from: MadeUp.now) }

  private func going(_ run: String = MadeUp.run) -> Underway {
    .starting(MadeUp.made, run: run, at: MadeUp.now)
  }

  private func over(_ underway: Underway, after minutes: Moment) -> Underway {
    underway.after(.finish, at: start + minutes * MadeUp.minute)
  }

  private func saved(after minutes: Moment, took: Int) -> MadeUpHealth.Call {
    .save(
      WorkoutRecord(endedAt: start + minutes * MadeUp.minute, minutes: took, type: .strength))
  }

  func testAWorkoutIsOpenedRecordedPausedAndSavedOnce() async {
    let rig = await Rig().woken()
    await rig.follow(going())
    let paused = going().after(.pause, at: start + 10 * MadeUp.minute)
    await rig.follow(paused)
    let on = paused.after(.resume, at: start + 14 * MadeUp.minute)
    await rig.follow(on)
    await rig.follow(over(on, after: 30))
    await rig.follow(over(on, after: 30))
    XCTAssertEqual(rig.calls, [open, record, .pause, .resume, saved(after: 30, took: 26)])
    XCTAssertEqual(rig.closed, ["\(MadeUp.run) true"])
    XCTAssertNil(rig.keeper.state.open)
  }

  func testOneThatEndsWhileTheSessionIsStillOpeningIsRecordedInOrder() async {
    let rig = await Rig().woken()
    rig.health.meanwhile = { rig.keeper.follow(self.over(self.going(), after: 5)) }
    await rig.follow(going())
    // never recorded, so nothing is saved, and the iPhone is told so
    XCTAssertEqual(rig.calls, [open, .drop])
    XCTAssertEqual(rig.closed, ["\(MadeUp.run) false"])
  }

  func testUnderAMinuteNothingIsKept() async {
    let rig = await Rig().woken()
    await rig.follow(going())
    await rig.follow(going().after(.finish, at: start + 30_000))
    XCTAssertEqual(rig.calls, [open, record, .drop])
  }

  func testRefusedItStillRunsWithNoHeartRateAndIsNotSaved() async {
    let rig = await Rig(leave: .refused).woken()
    await rig.follow(going())
    rig.health.heard?(.heart(HeartReading(beats: 120, at: start)))
    XCTAssertNil(rig.keeper.heart(at: start))
    XCTAssertFalse(rig.keeper.isAskDue)
    await rig.follow(over(going(), after: 30))
    XCTAssertEqual(rig.calls, [open, .drop])
    XCTAssertEqual(rig.closed, ["\(MadeUp.run) false"], "the iPhone offers it by hand")
  }

  func testWithNoSessionAtAllItStillRunsAndIsTold() async {
    let rig = await Rig(leave: .refused).woken()
    rig.health.opens = false
    await rig.follow(going())
    XCTAssertEqual(rig.keeper.trouble, .failed)
    await rig.follow(going().after(.done(step: 0), at: start + MadeUp.minute))
    XCTAssertEqual(rig.calls, [open], "not tried at every change")
    await rig.follow(over(going(), after: 30))
    XCTAssertEqual(rig.closed, ["\(MadeUp.run) false"])
  }

  func testASaveThatFailsIsSaidNotToBeSaved() async {
    let rig = await Rig().woken()
    rig.health.saves = false
    await rig.follow(going())
    await rig.follow(over(going(), after: 30))
    XCTAssertEqual(rig.closed, ["\(MadeUp.run) false"])
  }

  func testWhileItIsSavingTheScreenCanSaySo() async {
    let rig = await Rig().woken()
    await rig.follow(going())
    var seen: Bool?
    rig.health.meanwhile = { seen = rig.keeper.isSaving }
    await rig.follow(over(going(), after: 30))
    XCTAssertEqual(seen, true)
    XCTAssertFalse(rig.keeper.isSaving)
  }

  // Asking

  func testTheFirstOneStartedOnTheIPhoneIsAskedAboutOnTheWatchAndThenRecorded() async {
    let rig = await Rig(leave: .notAsked).woken()
    XCTAssertFalse(rig.keeper.isAskDue, "never before a workout")
    await rig.follow(.following(going().state, at: start))
    XCTAssertTrue(rig.keeper.isAskDue)
    XCTAssertEqual(rig.calls, [open])
    let answer = await rig.keeper.ask()
    await rig.keeper.settled()
    XCTAssertEqual(answer, .given)
    XCTAssertFalse(rig.keeper.isAskDue)
    XCTAssertEqual(rig.calls, [open, .ask, record])
  }

  func testAllowedLaterInSettingsItIsRecordedFromThen() async {
    let rig = await Rig(leave: .refused).woken()
    await rig.follow(going())
    rig.health.leave = .given
    rig.keeper.front()
    await rig.keeper.settled()
    XCTAssertEqual(rig.calls, [open, record])
  }

  // The heart rate

  func testTheHeartRateIsShownWhileItIsNewAndGoneOnceTheWorkoutIs() async {
    let rig = await Rig().woken()
    await rig.follow(going())
    rig.health.heard?(.heart(HeartReading(beats: 132, at: start)))
    XCTAssertEqual(rig.keeper.heart(at: start + 29_999), 132)
    XCTAssertNil(rig.keeper.heart(at: start + 30_000), "the watch may be off the wrist")
    await rig.follow(over(going(), after: 30))
    XCTAssertNil(rig.keeper.heart(at: start))
    rig.health.heard?(.heart(HeartReading(beats: 99, at: start)))
    XCTAssertNil(rig.keeper.heart(at: start), "one that comes late is dropped")
  }

  func testAnOldHeartRateGoesByItselfAndANewOneStays() async {
    let rig = await Rig().woken()
    await rig.follow(going())
    rig.health.heard?(.heart(HeartReading(beats: 132, at: start)))
    await rig.clock.move(to: start + 20_000)
    rig.health.heard?(.heart(HeartReading(beats: 140, at: start + 20_000)))
    await rig.clock.move(to: start + 49_999)
    // asked for the moment it was read: what is there at all, however old
    XCTAssertEqual(rig.keeper.heart(at: start + 20_000), 140)
    await rig.clock.move(to: start + 50_000)
    XCTAssertNil(rig.keeper.heart(at: start + 20_000), "nothing else would draw the screen again")
  }

  func testAClearTakesTheHeartRateAndTheWorkoutWithIt() async {
    let rig = await Rig().woken()
    await rig.follow(going())
    rig.health.heard?(.heart(HeartReading(beats: 132, at: start)))
    await rig.follow(nil)
    XCTAssertEqual(rig.calls, [open, record, .drop])
    XCTAssertNil(rig.keeper.heart(at: start))
    XCTAssertEqual(rig.closed, [], "nothing of it is told")
  }

  func testAnotherWorkoutInItsPlaceIsRecordedAndTheOldOneIsNotKept() async {
    let rig = await Rig().woken()
    await rig.follow(going())
    await rig.follow(going(MadeUp.otherRun))
    XCTAssertEqual(rig.calls, [open, record, .drop, open, record])
    XCTAssertEqual(rig.closed, [])
  }

  // Another app

  func testTakenByAnotherAppTheWorkoutGoesOnAndIsNeverTakenBack() async {
    let rig = await Rig().woken()
    await rig.follow(going())
    rig.health.heard?(.heart(HeartReading(beats: 132, at: start)))
    rig.health.heard?(.lost(.anotherApp))
    XCTAssertEqual(rig.keeper.trouble, .anotherApp)
    XCTAssertNil(rig.keeper.heart(at: start))
    XCTAssertEqual(rig.lost.run, MadeUp.run)
    await rig.follow(going().after(.done(step: 0), at: start + MadeUp.minute))
    rig.keeper.front()
    await rig.keeper.settled()
    XCTAssertEqual(rig.calls, [open, record])
    await rig.follow(over(going(), after: 30))
    XCTAssertEqual(rig.calls.last, saved(after: 30, took: 30), "what it recorded can still be saved")
  }

  func testOpenedAgainAfterAnotherAppTookItNoSessionIsOpened() async {
    let rig = await Rig(lost: MadeUp.run).woken(with: going())
    XCTAssertEqual(rig.calls, [])
    XCTAssertEqual(rig.keeper.trouble, .anotherApp)
    await rig.follow(over(going(), after: 30))
    XCTAssertEqual(rig.closed, ["\(MadeUp.run) false"])
    await rig.follow(going(MadeUp.otherRun))
    XCTAssertNil(rig.lost.run)
    XCTAssertNil(rig.keeper.trouble)
    XCTAssertEqual(rig.calls, [open, record])
  }

  func testWhatCouldNotOpenBehindIsTriedWhenTheAppIsInFront() async {
    let rig = await Rig().woken()
    rig.health.opens = false
    await rig.follow(going())
    rig.health.opens = true
    rig.keeper.front()
    await rig.keeper.settled()
    XCTAssertEqual(rig.calls, [open, open, record])
    XCTAssertNil(rig.keeper.trouble)
  }

  // Started on the iPhone

  func testTheIPhoneOpensASessionThatTheWorkoutTakesWhenItComes() async {
    let rig = Rig()
    rig.keeper.phoneAsked(WorkoutActivity(.strength))
    _ = await rig.woken()
    XCTAssertEqual(rig.calls, [open])
    await rig.follow(.following(going().state, at: start))
    XCTAssertEqual(rig.calls, [open, record])
    await rig.clock.move(to: start + 10 * MadeUp.minute)
    XCTAssertEqual(rig.calls, [open, record], "it is not given up now")
  }

  func testWhenTheWorkoutCameFirstTheIPhoneOpensNothingMore() async {
    let rig = await Rig().woken()
    await rig.follow(.following(going().state, at: start))
    rig.keeper.phoneAsked(WorkoutActivity(.strength))
    await rig.keeper.settled()
    XCTAssertEqual(rig.calls, [open, record])
  }

  func testASessionWhoseWorkoutNeverComesIsLetGo() async {
    let rig = await Rig().woken()
    rig.keeper.phoneAsked(WorkoutActivity(.run))
    await rig.keeper.settled()
    await rig.clock.move(to: start + SessionKeeper.workoutWaitMs - 1)
    XCTAssertEqual(rig.calls, [.open(WorkoutActivity(.run))])
    await rig.clock.move(to: start + SessionKeeper.workoutWaitMs)
    await rig.keeper.settled()
    XCTAssertEqual(rig.calls, [.open(WorkoutActivity(.run)), .drop])
    XCTAssertEqual(rig.closed, [])
  }

  func testTakenByAnotherAppBeforeItsWorkoutCameItIsNotTakenBack() async {
    let rig = await Rig().woken()
    rig.keeper.phoneAsked(WorkoutActivity(.strength))
    await rig.keeper.settled()
    rig.health.heard?(.lost(.anotherApp))
    await rig.follow(.following(going().state, at: start))
    XCTAssertEqual(rig.calls, [open])
    XCTAssertEqual(rig.keeper.trouble, .anotherApp)
  }

  // Ended by the system in the middle

  func testOpenedAgainInTheMiddleItTakesTheSessionTheSystemKept() async {
    let rig = Rig()
    rig.health.kept = RecoveredSession(recordingFrom: start, isPaused: true)
    _ = await rig.woken(with: going())
    XCTAssertEqual(rig.calls, [.resume], "it was paused, and the player is not")
    await rig.follow(over(going(), after: 30))
    XCTAssertEqual(rig.calls, [.resume, saved(after: 30, took: 30)])
    XCTAssertEqual(rig.closed, ["\(MadeUp.run) true"])
  }

  func testOneThatEndedWhileTheAppWasGoneIsSavedAtTheMomentItEnded() async {
    let rig = Rig()
    rig.health.kept = RecoveredSession(recordingFrom: start, isPaused: false)
    _ = await rig.woken(with: over(going(), after: 22))
    XCTAssertEqual(rig.calls, [saved(after: 22, took: 22)])
  }

  func testWithNoSessionKeptOneIsOpenedAndRecordedFromTheRealStart() async {
    let rig = await Rig().woken(with: going())
    XCTAssertEqual(rig.calls, [open, record])
  }

  func testASessionOfAnotherWorkoutOrOfNoneIsDropped() async {
    let other = Rig()
    other.health.kept = RecoveredSession(recordingFrom: start - MadeUp.hour, isPaused: false)
    _ = await other.woken(with: going())
    XCTAssertEqual(other.calls, [.drop, open, record])
    let none = Rig()
    none.health.kept = RecoveredSession(recordingFrom: start, isPaused: false)
    _ = await none.woken()
    XCTAssertEqual(none.calls, [.drop])
  }

  func testAFinishThatWasNotToldIsToldWhenTheAppOpensAgain() async throws {
    let done = over(going(), after: 30)
    let rig = await Rig().woken(with: done)
    XCTAssertEqual(rig.calls, [])
    XCTAssertEqual(rig.closed, ["\(MadeUp.run) false"])
  }

  func testNothingIsDoneBeforeTheAppHasReadWhatItKept() async {
    let rig = Rig()
    rig.keeper.follow(going())
    rig.keeper.front()
    await rig.clock.rest()
    XCTAssertEqual(rig.calls, [])
  }
}
