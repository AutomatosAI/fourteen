// The one next step of the watch's workout session (SessionPlan.swift): when it opens, what it records,
// and above all what is saved and what is not kept. Written before the plan: what may be kept or
// cleared fails here first.

import XCTest

@testable import FourteenCore

final class SessionPlanTests: XCTestCase {
  private let start = MadeUp.now

  private func going(_ run: String = MadeUp.run) -> Underway {
    .starting(MadeUp.made, run: run, at: start)
  }

  private func over(after minutes: Moment, _ run: String = MadeUp.run) -> Underway {
    going(run).after(.finish, at: start + minutes * MadeUp.minute)
  }

  private func state(
    _ wanted: Underway?, open: OpenSession? = nil, leave: HealthLeave = .given
  ) -> SessionState {
    var state = SessionState()
    state.wanted = wanted
    state.open = open
    state.leave = leave
    return state
  }

  private func recording(_ run: String? = MadeUp.run, isPaused: Bool = false) -> OpenSession {
    OpenSession(run: run, recording: .on, isPaused: isPaused)
  }

  func testNothingUnderWayAsksForNothing() {
    XCTAssertNil(state(nil).next)
  }

  func testAWorkoutOpensASessionForItsKindAndThenRecordsFromItsStart() {
    let kind = WorkoutActivity(.strength)
    XCTAssertEqual(state(going()).next, .open(kind, run: MadeUp.run))
    let opened = OpenSession(run: MadeUp.run)
    XCTAssertEqual(state(going(), open: opened).next, .record(from: start))
    XCTAssertNil(state(going(), open: recording()).next)
  }

  func testOneTheIPhoneHasIsRecordedJustAsOneOfThisWatchs() {
    let theirs = Underway.following(going().state, at: start)
    XCTAssertEqual(state(theirs, open: OpenSession(run: MadeUp.run)).next, .record(from: start))
    let done = Underway.following(over(after: 30).state, at: start)
    guard case .save = state(done, open: recording()).next else { return XCTFail("not saved") }
  }

  func testNothingIsRecordedUntilAppleHealthAllowsIt() {
    for leave in [HealthLeave.notAsked, .refused] {
      XCTAssertNil(state(going(), open: OpenSession(run: MadeUp.run), leave: leave).next)
    }
    let refused = OpenSession(run: MadeUp.run, recording: .refused)
    XCTAssertNil(state(going(), open: refused).next)
  }

  func testPauseAndResumeFollowThePlayer() {
    let paused = going().after(.pause, at: start + MadeUp.minute)
    XCTAssertEqual(state(paused, open: recording()).next, .pause)
    XCTAssertNil(state(paused, open: recording(isPaused: true)).next)
    XCTAssertEqual(state(going(), open: recording(isPaused: true)).next, .resume)
  }

  func testUnderAMinuteIsThrownAwayAndAMinuteIsSaved() {
    let short = going().after(.finish, at: start + 59_999)
    XCTAssertEqual(state(short, open: recording()).next, .drop)
    let saved = WorkoutRecord(endedAt: start + MadeUp.minute, minutes: 1, type: .strength)
    XCTAssertEqual(state(over(after: 1), open: recording()).next, .save(saved))
  }

  func testWhatIsSavedSaysTheMinutesWithNoPauseInThem() {
    let paused = going().after(.pause, at: start + 5 * MadeUp.minute)
    let done = paused.after(.finish, at: start + 25 * MadeUp.minute)
    XCTAssertEqual(
      state(done, open: recording()).next,
      .save(WorkoutRecord(endedAt: start + 25 * MadeUp.minute, minutes: 5, type: .strength)))
  }

  func testOneAppleHealthMayNotHaveIsNotSaved() {
    for recording in [OpenSession.Recording.notYet, .refused] {
      let open = OpenSession(run: MadeUp.run, recording: recording)
      XCTAssertEqual(state(over(after: 30), open: open).next, .drop)
    }
  }

  func testAWorkoutThatIsGoneOrReplacedIsNotKept() {
    XCTAssertEqual(state(nil, open: recording()).next, .drop, "cleared, or put away")
    XCTAssertEqual(state(going(MadeUp.otherRun), open: recording()).next, .drop)
    XCTAssertEqual(state(over(after: 30, MadeUp.otherRun), open: recording()).next, .drop)
  }

  func testAFinishWithNoSessionIsClosedOnce() {
    var done = state(over(after: 30))
    XCTAssertEqual(done.next, .close(run: MadeUp.run))
    done.closed = MadeUp.run
    XCTAssertNil(done.next)
  }

  /** It ended here by its clock and was saved; the iPhone, paused out of reach, was still going. */
  func testOneThatGoesOnAfterItWasSavedIsNotSavedTwice() {
    var again = state(going(), open: OpenSession(run: MadeUp.run))
    again.closed = MadeUp.run
    XCTAssertNil(again.next)
    again.wanted = over(after: 40)
    XCTAssertEqual(again.next, .drop)
  }

  func testASessionTheSystemEndedIsLeftAloneAndStillSavedAtTheEnd() {
    var ended = recording()
    ended.isLive = false
    let paused = going().after(.pause, at: start + MadeUp.minute)
    XCTAssertNil(state(paused, open: ended).next)
    guard case .save = state(over(after: 30), open: ended).next else { return XCTFail("not saved") }
  }

  func testABarredWorkoutOpensNoSession() {
    var barred = state(going())
    barred.barred = MadeUp.run
    XCTAssertNil(barred.next)
    barred.wanted = going(MadeUp.otherRun)
    XCTAssertEqual(barred.next, .open(WorkoutActivity(.strength), run: MadeUp.otherRun))
  }

  func testASessionTheIPhoneAskedForWaitsForItsWorkoutAndTakesIt() {
    var asked = state(nil)
    asked.asked = WorkoutActivity(.run)
    XCTAssertEqual(asked.next, .open(WorkoutActivity(.run), run: nil))
    XCTAssertNil(state(nil, open: OpenSession(run: nil)).next)
    XCTAssertEqual(state(going(), open: OpenSession(run: nil)).next, .claim(run: MadeUp.run))
    XCTAssertEqual(state(nil, open: OpenSession(run: nil, isGivenUp: true)).next, .drop)
  }

  /** The last workout stays under way, finished, for the rest of its day. */
  func testALastWorkoutThatIsOverDoesNotStandInTheWayOfOneTheIPhoneStarts() {
    var last = state(over(after: 30))
    last.closed = MadeUp.run
    last.asked = WorkoutActivity(.yoga)
    XCTAssertEqual(last.next, .open(WorkoutActivity(.yoga), run: nil))
    last.asked = nil
    last.open = OpenSession(run: nil)
    XCTAssertNil(last.next)
  }

  func testStartAsksAboutAWorkoutGoingAndThenAboutAppleHealth() {
    let mine = going()
    XCTAssertEqual(StartAsk.all(going: nil, leave: .given), [])
    XCTAssertEqual(StartAsk.all(going: nil, leave: .refused), [], "asked once, never again")
    XCTAssertEqual(StartAsk.all(going: nil, leave: .notAsked), [.health])
    XCTAssertEqual(StartAsk.all(going: mine, leave: .notAsked), [.inPlaceOf(mine), .health])
  }
}
