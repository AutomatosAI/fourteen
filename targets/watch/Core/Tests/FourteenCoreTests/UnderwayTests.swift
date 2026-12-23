// Who has the workout (docs/watch-link.md, "Either way: the workout under way"): a higher turn, then a
// higher rev; Carry on here; and two devices that were apart and meet again, whichever hears the other
// first. Both sides are played by this one rule, as the iPhone's is the same (src/watch/messages-rules.ts).

import XCTest

@testable import FourteenCore

final class UnderwayTests: XCTestCase {
  private let now = MadeUp.now
  private let zone = MadeUp.lisbon

  private func begun(_ run: String = MadeUp.run, at start: Moment = MadeUp.now) -> Underway {
    .starting(MadeUp.made, run: run, at: start)
  }

  /** Two devices after each has heard everything the other had to say, from the first state each sent. */
  private func met(_ one: Underway, _ two: Underway, oneHearsFirst: Bool) -> (Underway?, Underway?) {
    var held: [Underway?] = [one, two]
    var onTheWay = [(to: 0, state: two.state), (to: 1, state: one.state)]
    if !oneHearsFirst { onTheWay.reverse() }
    var heard = 0
    while !onTheWay.isEmpty {
      heard += 1
      XCTAssertLessThan(heard, 10, "they go on sending for ever")
      if heard >= 10 { break }
      let next = onTheWay.removeFirst()
      switch Meeting.between(held[next.to], next.state, at: next.state.player.touchedAt) {
      case .taken(let theirs, _): held[next.to] = theirs
      case .sendBack:
        if let mine = held[next.to]?.state { onTheWay.append((to: 1 - next.to, state: mine)) }
      case .nothing: break
      }
    }
    return (held[0], held[1])
  }

  private func assertAgreed(
    _ one: Underway, _ two: Underway, stands: Underway, _ what: String,
    file: StaticString = #filePath, line: UInt = #line
  ) {
    for oneHearsFirst in [true, false] {
      let (first, second) = met(one, two, oneHearsFirst: oneHearsFirst)
      let order = "\(what), the \(oneHearsFirst ? "first" : "second") hearing first"
      XCTAssertEqual(first?.state, stands.state, order, file: file, line: line)
      XCTAssertEqual(second?.state, stands.state, order, file: file, line: line)
      XCTAssertEqual(first?.isMine, one == stands, order, file: file, line: line)
      XCTAssertEqual(second?.isMine, two == stands, order, file: file, line: line)
    }
  }

  func testOnlyAPersonsChangeRaisesTheRevAndAClocksEndDoes() {
    let start = begun()
    XCTAssertEqual([start.state.turn, start.state.rev], [1, 0])
    let resting = start.after(.done(step: 0), at: now + 1_000)
    XCTAssertEqual(resting.state.rev, 1)
    XCTAssertEqual(resting.after(.done(step: 0), at: now + 1_200), resting)
    let planking = resting.after(.tick, at: now + 32_000)
    XCTAssertEqual(planking.player.index, 2)
    XCTAssertEqual(planking.state.rev, 1, "both devices work a clock out")
    let plank = Move(name: "Plank", reps: nil, seconds: 40, rest: 20, note: nil)
    let hold = Workout(
      kind: .workout, title: "One hold", minutes: 5, kit: [],
      parts: [WorkoutPart(part: .main, rounds: 1, moves: [plank])])
    let made = WorkoutBody(itemId: nil, type: .other, writer: nil, programme: nil, workout: hold)
    let over = Underway.starting(made, run: MadeUp.run, at: now).after(.tick, at: now + 60_000)
    XCTAssertEqual(over.player.finishedAt, now + 40_000)
    XCTAssertEqual(over.state.rev, 1, "a finish is sent, whoever or whatever made it")
  }

  func testTheOneThatFollowsChangesNoRev() {
    let following = Underway.following(begun().after(.done(step: 0), at: now).state, at: now)
    let ticked = following.after(.tick, at: now + 31_000)
    XCTAssertEqual(ticked.player.index, 2)
    XCTAssertEqual(ticked.state.rev, following.state.rev)
    XCTAssertFalse(ticked.isMine)
  }

  func testCarryOnHereTakesItAsItWas() throws {
    let following = Underway.following(begun().after(.done(step: 0), at: now).state, at: now)
    let ours = try XCTUnwrap(following.carriedOn(at: now + 5_000))
    XCTAssertTrue(ours.isMine)
    XCTAssertEqual([ours.state.turn, ours.state.rev], [2, 0])
    XCTAssertEqual(ours.player, following.player)
    XCTAssertNil(ours.carriedOn(at: now + 6_000), "it has it already")
    let over = Underway.following(begun().after(.finish, at: now).state, at: now)
    XCTAssertNil(over.carriedOn(at: now + 5_000))
  }

  // Whose words it is, is said by the device it began on, and nothing done to the workout changes it.
  func testTheWriterStaysFromTheStartToTheFinishWhicheverDeviceHasIt() throws {
    let writers: [WorkoutWriter?] = [.trainer, .chef, .app, nil]
    for writer in writers {
      let made = WorkoutBody(
        itemId: "x", type: .strength, writer: writer, programme: nil, workout: MadeUp.workout)
      let start = Underway.starting(made, run: MadeUp.run, at: now)
      let paused = start.after(.done(step: 0), at: now + 1_000).after(.pause, at: now + 2_000)
      let theirs = Underway.following(paused.state, at: now)
      let ours = try XCTUnwrap(theirs.carriedOn(at: now + 3_000))
      let over = ours.after(.resume, at: now + 4_000).after(.finish, at: now + 5_000)
      XCTAssertNotNil(over.player.finishedAt)
      let said = [start, paused, theirs, ours, over, over.told(saved: true)].map(\.state.writer)
      XCTAssertEqual(said, Array(repeating: writer, count: 6))
    }
  }

  // The iPhone may read who wrote a room's workout only after it began: the state comes again with it.
  func testAWriterTheIPhoneReadLateIsTaken() throws {
    let first = MadeUp.state(MadeUp.player(), writer: nil)
    let following = try MadeUp.wrist().hearing(try MadeUp.text(first), at: now, in: zone).wrist
    XCTAssertNil(following.underway?.state.writer)
    let late = MadeUp.state(MadeUp.player(), rev: 1, writer: .chef)
    let heard = following.hearing(try MadeUp.text(late), at: now, in: zone)
    XCTAssertEqual(heard.wrist.underway?.state.writer, .chef)
    XCTAssertEqual(heard.tasks, [], "the same workout, and not this watch's to send")
  }

  func testAnOlderStateChangesNothing() {
    let start = begun()
    let later = Underway.following(start.after(.done(step: 0), at: now + 1_000).state, at: now + 1_000)
    XCTAssertEqual(Meeting.between(later, start.state, at: now), .nothing)
    XCTAssertEqual(Meeting.between(later, later.state, at: now), .nothing)
    let earlier = begun(MadeUp.otherRun, at: now - MadeUp.minute)
    XCTAssertEqual(Meeting.between(later, earlier.state, at: now), .nothing, "another workout, begun before")
  }

  func testTwoThatWereApartAgreeOnTheHigherTurn() throws {
    let start = begun()
    let first = (0..<3).reduce(start) { held, step in
      held.after(.done(step: step), at: now + Moment(step + 1) * 1_000)
    }
    XCTAssertEqual(first.state.rev, 3)
    let carried = try XCTUnwrap(Underway.following(start.state, at: now).carriedOn(at: now + 9_000))
    assertAgreed(first, carried, stands: carried, "carried on, and nothing done since")
    let second = carried.after(.done(step: 0), at: now + 10_000)
    assertAgreed(first, second, stands: second, "carried on, with fewer changes")
    let over = first.after(.finish, at: now + 20_000)
    assertAgreed(over, second, stands: second, "finished by the one that gave it up")
  }

  func testItComesBackToTheFirstWithAHigherTurnStill() throws {
    let start = begun()
    let two = try XCTUnwrap(Underway.following(start.state, at: now).carriedOn(at: now + 1_000))
    let three = try XCTUnwrap(Underway.following(two.state, at: now).carriedOn(at: now + 2_000))
    XCTAssertEqual(three.state.turn, 3)
    assertAgreed(two.after(.pause, at: now + 3_000), three, stands: three, "carried on twice")
  }

  func testTwoStartedApartAgreeOnTheLater() {
    let earlier = begun(MadeUp.otherRun).after(.done(step: 0), at: now + 1_000)
    let later = begun(MadeUp.run, at: now + MadeUp.minute)
    assertAgreed(earlier, later, stands: later, "two workouts")
    let same = begun(MadeUp.otherRun)
    assertAgreed(begun(MadeUp.run), same, stands: same, "two begun at one moment")
  }

  func testOneStillGoingStandsOverALaterOneThatIsFinished() {
    let going = begun(MadeUp.otherRun).after(.done(step: 0), at: now + 1_000)
    let over = begun(at: now + MadeUp.minute).after(.finish, at: now + 9 * MadeUp.minute)
    assertAgreed(over, going, stands: going, "the earlier is still going")
    let both = going.after(.finish, at: now + 20 * MadeUp.minute)
    assertAgreed(over, both, stands: over, "both finished: the later start")
  }

  func testTwoOfTheIPhonesOwnHaveNotMet() {
    let first = Underway.following(begun(MadeUp.otherRun).state, at: now)
    let next = begun(at: now + MadeUp.minute).after(.finish, at: now + 2 * MadeUp.minute)
    XCTAssertEqual(
      Meeting.between(first, next.state, at: now),
      .taken(.following(next.state, at: now), gaveWay: false), "it began the later one instead")
    let after = Underway.following(next.state, at: now)
    XCTAssertEqual(Meeting.between(after, first.state, at: now), .nothing, "said before that")
  }

  // Between a finish and Apple Health's answer another workout can take its place, here or from the iPhone.
  func testAFinishNotYetToldIsNotLostWithItsPlace() throws {
    let end = now + 25 * MadeUp.minute
    let finished = try XCTUnwrap(try MadeUp.training().tapped(.finish, at: end, in: zone).heard).wrist
    let theirs = MadeUp.state(MadeUp.player(), run: MadeUp.otherRun)
    let met = finished.hearing(try MadeUp.text(theirs), at: end, in: zone)
    let begun = try XCTUnwrap(finished.starting(MadeUp.arms, run: MadeUp.otherRun, at: end, in: zone))
    for heard in [met, begun] {
      XCTAssertEqual(heard.wrist.underway?.run, MadeUp.otherRun)
      XCTAssertEqual(heard.wrist.facts.map(\.id), [MadeUp.run])
      XCTAssertTrue(heard.tasks.contains(.sendFacts(heard.wrist.facts.map(\.text))))
      guard case .finished(let body) = heard.wrist.facts.first?.body else { return XCTFail("no fact") }
      XCTAssertFalse(body.saved, "Apple Health has not said so")
      XCTAssertEqual(body.player.finishedAt, end)
    }
    let told = try XCTUnwrap(
      finished.tellingFinish(saved: true, id: "fact-of-tom-00000001", at: end, in: zone)).wrist
    let after = told.hearing(try MadeUp.text(theirs), at: end, in: zone)
    XCTAssertEqual(after.wrist.facts, told.facts, "told once")
    let short = try XCTUnwrap(try MadeUp.training().tapped(.finish, at: now + 59_000, in: zone).heard)
    XCTAssertEqual(short.wrist.hearing(try MadeUp.text(theirs), at: end, in: zone).wrist.facts, [])
  }

  func testTheWatchGivesWayAndSaysSo() throws {
    let training = try MadeUp.training()
    let later = MadeUp.state(MadeUp.player(at: now + 1), run: MadeUp.otherRun)
    let other = training.hearing(try MadeUp.text(later), at: now + 1, in: zone)
    XCTAssertEqual(other.tasks, [.endWorkout, .sayItGaveWay, .renewContext])
    XCTAssertEqual(other.wrist.underway?.isMine, false)
    let theirs = MadeUp.state(MadeUp.player(), turn: 2)
    let heard = training.hearing(try MadeUp.text(theirs), at: now, in: zone)
    XCTAssertEqual(heard.tasks, [.renewContext], "the same workout, carried on there: no other's place")
    XCTAssertEqual(heard.wrist.underway?.isMine, false)
    XCTAssertEqual(
      heard.wrist.context(at: now, in: zone),
      [.held(HeldBody(workouts: [MadeUp.legs, MadeUp.arms]))], "its own state leaves its context")
    let back = training.hearing(
      try MadeUp.text(MadeUp.state(MadeUp.player(), rev: 0), at: now + 1), at: now, in: zone)
    XCTAssertEqual(back.tasks, [], "the same state twice")
    let done = try XCTUnwrap(training.tapped(.done(step: 0), at: now, in: zone).heard).wrist
    let older = done.hearing(try MadeUp.text(MadeUp.state(MadeUp.player())), at: now, in: zone)
    XCTAssertEqual(older, Heard(wrist: done, tasks: [.sendState]))
  }

  func testAStateKeptTooLongIsNotTakenAndGivesWayToAny() throws {
    let old = MadeUp.player(at: now - 4 * MadeUp.hour)
    let wrist = try MadeUp.wrist()
    let heard = wrist.hearing(try MadeUp.text(MadeUp.state(old)), at: now, in: zone)
    XCTAssertEqual(heard, Heard(wrist: wrist))
    let later = now + 4 * MadeUp.hour
    let paused = MadeUp.player(at: now - MadeUp.minute).after(.pause, at: later)
    let fresh = MadeUp.state(paused, run: MadeUp.otherRun)
    let left = try MadeUp.training()
    let met = left.hearing(try MadeUp.text(fresh), at: later, in: zone)
    XCTAssertEqual(met.wrist.underway?.run, MadeUp.otherRun)
    XCTAssertEqual(left.ticked(at: later, in: zone).tasks, [.endWorkout, .renewContext])
  }

  func testATapIsAppliedHereOrAskedOfTheIPhone() throws {
    let training = try MadeUp.training()
    let applied = try XCTUnwrap(training.tapped(.done(step: 0), at: now, in: zone).heard)
    XCTAssertEqual(applied.tasks, [.sendState, .renewContext])
    let pressed = try XCTUnwrap(applied.wrist.tapped(.done(step: 0), at: now, in: zone).heard)
    XCTAssertEqual(pressed, Heard(wrist: applied.wrist), "a second press sends nothing")
    let following = try MadeUp.following()
    let ask = ActBody(run: MadeUp.run, action: .skip, step: 0)
    XCTAssertEqual(following.tapped(.skip(step: 0), at: now, in: zone), .ask(ask))
    XCTAssertEqual(try MadeUp.wrist().tapped(.pause, at: now, in: zone), .nothing)
  }

  func testStartingHereNeedsTheWorkoutAndNoIPhone() throws {
    let wrist = try MadeUp.wrist()
    XCTAssertNil(wrist.starting("workout-nobody-named", run: MadeUp.run, at: now, in: zone))
    let begun = try XCTUnwrap(wrist.starting(MadeUp.legs, run: MadeUp.run, at: now, in: zone))
    XCTAssertEqual(begun.tasks, [.sendState, .renewContext])
    XCTAssertEqual(begun.wrist.underway?.isMine, true)
    let inPlace = try XCTUnwrap(
      begun.wrist.starting(MadeUp.arms, run: MadeUp.otherRun, at: now + 1, in: zone))
    XCTAssertEqual(inPlace.tasks, [.endWorkout, .sendState, .renewContext])
  }

  func testCarryOnIsOfferedOnlyOutOfReach() throws {
    let following = try MadeUp.following()
    XCTAssertFalse(following.canCarryOn(at: now, in: zone, isInReach: true))
    XCTAssertTrue(following.canCarryOn(at: now, in: zone, isInReach: false))
    let ours = try XCTUnwrap(following.carryingOn(at: now, in: zone))
    XCTAssertEqual(ours.tasks, [.sendState, .renewContext])
    XCTAssertFalse(ours.wrist.canCarryOn(at: now, in: zone, isInReach: false))
    XCTAssertFalse(try MadeUp.wrist().canCarryOn(at: now, in: zone, isInReach: false))
  }

  func testAFinishIsToldOnceByTheDeviceThatHadIt() throws {
    let end = now + 25 * MadeUp.minute
    let id = "fact-of-tom-00000001"
    let finished = try XCTUnwrap(try MadeUp.training().tapped(.finish, at: end, in: zone).heard).wrist
    let told = try XCTUnwrap(finished.tellingFinish(saved: false, id: id, at: end, in: zone))
    guard case .finished(let body) = told.wrist.facts.first?.body else { return XCTFail("no fact") }
    XCTAssertFalse(body.saved)
    XCTAssertEqual(body.player.finishedAt, end)
    XCTAssertNil(told.wrist.tellingFinish(saved: false, id: id, at: end, in: zone), "once")
    let short = try XCTUnwrap(try MadeUp.training().tapped(.finish, at: now + 59_000, in: zone).heard)
    XCTAssertNil(short.wrist.tellingFinish(saved: false, id: id, at: end, in: zone), "thrown away")
    let theirs = MadeUp.state(MadeUp.player().after(.finish, at: end), rev: 1)
    let following = try MadeUp.following().hearing(try MadeUp.text(theirs), at: end, in: zone).wrist
    let known = try XCTUnwrap(following.tellingFinish(saved: true, id: id, at: end, in: zone))
    XCTAssertEqual(known.tasks, [], "the iPhone's own is not this watch's to tell")
    XCTAssertEqual(known.wrist.facts, [])
    XCTAssertEqual(known.wrist.underway?.isSaved, true)
    XCTAssertNil(known.wrist.tellingFinish(saved: false, id: id, at: end, in: zone), "once")
  }

  func testWhatAppleHealthMadeOfItIsKept() throws {
    let end = now + 25 * MadeUp.minute
    let finished = try XCTUnwrap(try MadeUp.training().tapped(.finish, at: end, in: zone).heard).wrist
    XCTAssertNil(finished.underway?.isSaved)
    for saved in [true, false] {
      let told = try XCTUnwrap(
        finished.tellingFinish(saved: saved, id: "fact-of-tom-00000001", at: end, in: zone)).wrist
      XCTAssertEqual(Wrist.read(try told.text()).underway?.isSaved, saved)
    }
    // one kept before this was: it is read, and says nothing of it
    let before = try finished.text()
    XCTAssertFalse(before.contains("isSaved"))
    XCTAssertEqual(Wrist.read(before).underway, finished.underway)
  }

  // The app was asleep with the wrist down and no session when a last plank ran out, and the first thing
  // it hears is that another workout has begun on the iPhone.
  func testALastStepThatRanOutAsleepIsStillTold() throws {
    let plank = Move(name: "Plank", reps: nil, seconds: 120, rest: 0, note: nil)
    let made = WorkoutBody(
      itemId: nil, type: .other, writer: nil, programme: nil,
      workout: Workout(
        kind: .workout, title: "One hold", minutes: 5, kit: [],
        parts: [WorkoutPart(part: .main, rounds: 1, moves: [plank])]))
    var asleep = try MadeUp.wrist()
    asleep.underway = .starting(made, run: MadeUp.run, at: now)
    let later = now + 10 * MadeUp.minute
    let theirs = MadeUp.state(MadeUp.player(at: later), run: MadeUp.otherRun)
    let heard = asleep.hearing(try MadeUp.text(theirs, at: later), at: later, in: zone)
    XCTAssertEqual(heard.wrist.underway?.run, MadeUp.otherRun)
    XCTAssertFalse(heard.tasks.contains(.sayItGaveWay), "it was over")
    XCTAssertEqual(heard.wrist.facts.map(\.id), [MadeUp.run])
    guard case .finished(let body) = heard.wrist.facts.first?.body else { return XCTFail("no fact") }
    XCTAssertEqual(body.player.finishedAt, now + 120_000, "when the clock ran out, not when it was heard")
    let begun = try XCTUnwrap(asleep.starting(MadeUp.legs, run: MadeUp.otherRun, at: later, in: zone))
    XCTAssertEqual(begun.wrist.facts.map(\.id), [MadeUp.run], "and when the other began here")
  }

  func testAFinishedStateStaysInTheContextForItsDay() throws {
    let end = now + 25 * MadeUp.minute
    let nextDay = now + 6 * MadeUp.hour
    let finished = try XCTUnwrap(try MadeUp.training().tapped(.finish, at: end, in: zone).heard).wrist
    let state = try XCTUnwrap(finished.underway?.state)
    let holds = LinkBody.held(HeldBody(workouts: [MadeUp.legs, MadeUp.arms]))
    XCTAssertEqual(finished.context(at: now + 5 * MadeUp.hour, in: zone), [holds, .state(state)])
    XCTAssertEqual(
      finished.context(at: nextDay, in: zone), [holds, .state(state)], "it is still to be told")
    let told = try XCTUnwrap(
      finished.tellingFinish(saved: true, id: "fact-of-tom-00000001", at: end, in: zone)).wrist
    XCTAssertEqual(told.context(at: now + 5 * MadeUp.hour, in: zone), [holds, .state(state)])
    let after = told.ticked(at: nextDay, in: zone)
    XCTAssertEqual(after.wrist.context(at: nextDay, in: zone), [holds])
    XCTAssertEqual(after.tasks, [.renewContext], "the day being over is a change to hand over")
    XCTAssertEqual(after.wrist.ticked(at: nextDay, in: zone).tasks, [], "once")
  }
}
