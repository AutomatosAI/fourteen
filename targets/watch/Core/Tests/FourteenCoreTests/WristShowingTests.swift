// From a note to what the watch shows (docs/watch-link.md, `note`; PRD-009 US-907, US-908), and what a
// change feels like (watch standard W5.1).

import XCTest

@testable import FourteenCore

final class WristShowingTests: XCTestCase {
  private let now = MadeUp.now
  private let zone = MadeUp.lisbon

  private func pages(_ wrist: Wrist, at moment: Moment? = nil) throws -> WristPages {
    try XCTUnwrap(wrist.showing(at: moment ?? now, in: zone, isInReach: true).pages)
  }

  func testAWatchThatHasHeardNothingAsksForTheIPhone() {
    XCTAssertEqual(Wrist.nobody.showing(at: now, in: zone, isInReach: true), .openIPhone)
    XCTAssertNil(Wrist.nobody.face)
  }

  func testTheDaysNoteIsShownWhole() throws {
    let note = MadeUp.note()
    let shown = try pages(try MadeUp.wrist())
    let figures = try XCTUnwrap(shown.figures)
    XCTAssertEqual(shown.look, note.look)
    XCTAssertEqual(shown.group, note.group)
    XCTAssertEqual(figures.week, note.week)
    XCTAssertEqual(figures.sessions, note.sessions)
    XCTAssertEqual(figures.trainedToday, 3)
    XCTAssertEqual(figures.askDry, MadeUp.today)
    XCTAssertEqual(figures.table, note.table)
    XCTAssertEqual(shown.workouts.map(\.id), [MadeUp.legs, MadeUp.arms])
    XCTAssertEqual(shown.workouts.map(\.as), [.next, .book])
  }

  func testOnlyAWorkoutTheWatchHasIsListed() throws {
    let context = [try MadeUp.text(.note(MadeUp.note()))]
    let noted = Wrist.nobody.hearing(context: context, at: now, in: zone).wrist
    XCTAssertEqual(try pages(noted).workouts, [])
  }

  func testANewDayBeforeTheNewNoteShowsNoFigure() throws {
    let wrist = try MadeUp.wrist()
    let midnight = now + 5 * MadeUp.hour + 55 * MadeUp.minute
    XCTAssertNotNil(try pages(wrist, at: midnight - 1).figures)
    let shown = try pages(wrist, at: midnight)
    XCTAssertNil(shown.figures)
    XCTAssertEqual(shown.workouts.count, 2, "starting one needs no iPhone")
    XCTAssertEqual(shown.group.name, "The lads", "who the pint button tells")
    XCTAssertNil(wrist.answeringDry(.dry, id: "fact-of-tom-00000001", at: midnight, in: zone))
    XCTAssertNotNil(wrist.starting(MadeUp.legs, run: MadeUp.run, at: midnight, in: zone))
  }

  func testANoteOfADayStillToComeIsShown() throws {
    let wrist = try MadeUp.wrist(MadeUp.note(day: "2027-02-02"))
    XCTAssertNotNil(try pages(wrist).figures)
  }

  func testTheQuestionGoesAsSoonAsItIsAnswered() throws {
    let wrist = try MadeUp.wrist()
    let id = "fact-of-tom-00000001"
    let answered = try XCTUnwrap(wrist.answeringDry(.drink, id: id, at: now, in: zone)).wrist
    XCTAssertNotNil(try pages(answered).figures)
    XCTAssertNil(try pages(answered).figures?.askDry)
    XCTAssertNil(answered.answeringDry(.dry, id: id, at: now, in: zone), "asked once")
    guard case .dry(let body) = answered.facts.first?.body else { return XCTFail("no fact") }
    XCTAssertEqual(body, DryBody(day: MadeUp.today, answer: .drink))
    let nothingToAsk = try MadeUp.wrist(MadeUp.note(askDry: nil))
    XCTAssertNil(nothingToAsk.answeringDry(.dry, id: id, at: now, in: zone))
  }

  func testTheFaceKnowsTheWeekAndNothingElse() throws {
    let wrist = try MadeUp.wrist()
    let face = try XCTUnwrap(wrist.face)
    XCTAssertEqual(face.week, NoteBody.Week(score: 10, outOf: 14))
    let text = String(decoding: try JSONEncoder().encode(face), as: UTF8.self)
    guard case .object(let fields) = JSONTree(text: text) else { return XCTFail(text) }
    XCTAssertEqual(Set(fields.keys), ["v", "day", "look", "week"])
  }

  func testAWorkoutGoingIsShownOverThePages() throws {
    let resting = try XCTUnwrap(
      try MadeUp.training().tapped(.done(step: 0), at: now, in: zone).heard).wrist
    let screen = try XCTUnwrap(resting.showing(at: now, in: zone, isInReach: false).screen)
    XCTAssertEqual(screen.step, .rest(seconds: 30))
    guard case .next(let next) = screen.beside else { return XCTFail("no room, so what is next") }
    XCTAssertEqual(next?.move.name, "Plank")
    XCTAssertFalse(screen.canCarryOn)
    let later = try XCTUnwrap(
      resting.showing(at: now + 31_000, in: zone, isInReach: false).screen)
    XCTAssertEqual(later.step.ofMove?.move.name, "Plank", "a clock that ran out has moved it on")
    let finished = try XCTUnwrap(resting.tapped(.finish, at: now, in: zone).heard).wrist
    XCTAssertNotNil(finished.showing(at: now, in: zone, isInReach: true).pages)
  }

  // "Written by AI" is drawn from this, on the device that has the workout and on the one that follows.
  func testAWorkoutGoingSaysWhoseWordsItIs() throws {
    let own = try MadeUp.training().showing(at: now, in: zone, isInReach: true)
    XCTAssertEqual(try XCTUnwrap(own.screen).writer, MadeUp.made.writer)
    let writers: [WorkoutWriter?] = [.chef, .app, nil]
    for writer in writers {
      let theirs = MadeUp.state(MadeUp.player(), writer: writer)
      let following = try MadeUp.wrist().hearing(try MadeUp.text(theirs), at: now, in: zone).wrist
      let kept = Wrist.read(try following.text())
      for wrist in [following, kept] {
        let shown = wrist.showing(at: now, in: zone, isInReach: false)
        XCTAssertEqual(try XCTUnwrap(shown.screen).writer, writer)
      }
    }
  }

  func testTheOthersGoGreyOutOfReach() throws {
    let anna = RoomBody.Person(initial: "A", state: .going, step: 1, steps: 3)
    let room = LinkBody.room(RoomBody(run: MadeUp.run, live: true, people: [anna]))
    let following = try MadeUp.following()
      .hearing(try MadeUp.text(room), at: now, in: zone).wrist
    let near = try XCTUnwrap(following.showing(at: now, in: zone, isInReach: true).screen)
    XCTAssertEqual(near.beside, .room(people: [anna], live: true))
    XCTAssertFalse(near.canCarryOn)
    let away = try XCTUnwrap(following.showing(at: now, in: zone, isInReach: false).screen)
    XCTAssertEqual(away.beside, .room(people: [anna], live: false))
    XCTAssertTrue(away.canCarryOn)
  }
}

final class WristHapticTests: XCTestCase {
  private let now = MadeUp.now

  func testTheNamesAreTheStandards() {
    XCTAssertEqual(
      WristHaptic.allCases.map(\.rawValue),
      [
        "start", "stop", "directionUp", "directionDown", "click", "success", "failure",
        "notification",
      ])
  }

  func testEachChangeOfStateHasItsOwn() {
    let start = MadeUp.player()
    let resting = start.after(.done(step: 0), at: now)
    let planking = resting.after(.tick, at: now + 30_000)
    let paused = planking.after(.pause, at: now + 31_000)
    let resumed = paused.after(.resume, at: now + 40_000)
    let over = resumed.after(.finish, at: now + 50_000)
    let nobody: Player? = nil
    XCTAssertEqual(WristHaptic.change(from: nobody, to: start), .start)
    XCTAssertEqual(WristHaptic.change(from: start, to: resting), .directionDown, "a rest has begun")
    XCTAssertEqual(WristHaptic.change(from: resting, to: planking), .directionUp, "the rest is over")
    XCTAssertEqual(WristHaptic.change(from: planking, to: paused), .directionDown)
    XCTAssertNil(WristHaptic.change(from: paused, to: resumed))
    XCTAssertEqual(WristHaptic.change(from: resumed, to: over), .stop)
    XCTAssertNil(WristHaptic.change(from: over, to: over))
    XCTAssertNil(WristHaptic.change(from: start, to: start))
    XCTAssertNil(WristHaptic.change(from: nobody, to: over), "one that was over before it was seen")
    let away = resting.after(.tick, at: now + 300_000)
    XCTAssertEqual(WristHaptic.change(from: resting, to: away), .directionUp, "one for many steps")
  }

  func testAnotherWorkoutIsAnotherStartAndOneThatIsGoneIsAnEnd() {
    let one = Underway.starting(MadeUp.made, run: MadeUp.run, at: now)
    let two = Underway.starting(MadeUp.made, run: MadeUp.otherRun, at: now)
    let none: Underway? = nil
    XCTAssertEqual(WristHaptic.change(from: one, to: two), .start)
    XCTAssertEqual(WristHaptic.change(from: one, to: none), .stop)
    XCTAssertNil(WristHaptic.change(from: one.after(.finish, at: now), to: none))
    XCTAssertNil(WristHaptic.change(from: none, to: none))
  }

  func testThreeLightTapsBeforeAClockEnds() {
    let resting = MadeUp.player().after(.done(step: 0), at: now)
    let end = now + 30_000
    XCTAssertEqual(resting.clicks(after: now), [end - 3_000, end - 2_000, end - 1_000])
    XCTAssertEqual(resting.clicks(after: end - 3_000), [end - 2_000, end - 1_000])
    XCTAssertEqual(resting.clicks(after: end - 1), [])
    XCTAssertEqual(resting.nextMoment(after: now), end - 3_000)
    XCTAssertEqual(resting.nextMoment(after: end - 1_000), end)
    XCTAssertNil(MadeUp.player().nextMoment(after: now), "a move in reps waits for the person")
    let paused = resting.after(.pause, at: now + 1_000)
    XCTAssertEqual(paused.clicks(after: now + 1_000), [])
    XCTAssertNil(paused.nextMoment(after: now + 1_000))
  }

  func testNoneAtTheMomentAShortRestBegins() {
    let moves = [
      Move(name: "Squats", reps: 10, seconds: nil, rest: 2, note: nil),
      Move(name: "Lunges", reps: 8, seconds: nil, rest: 0, note: nil),
    ]
    let short = Workout(
      kind: .workout, title: "Short rests", minutes: 5, kit: [],
      parts: [WorkoutPart(part: .main, rounds: 1, moves: moves)])
    let made = WorkoutBody(itemId: nil, type: .other, writer: nil, programme: nil, workout: short)
    let resting = Player.starting(made, at: now).after(.done(step: 0), at: now)
    XCTAssertEqual(resting.clicks(after: now - 5_000), [now + 1_000])
  }

  func testWhatWasSentAndWhatWasNot() {
    XCTAssertEqual(WristHaptic.sent(.done), .success)
    XCTAssertNil(WristHaptic.acted(.done))
    for result in AnswerBody.Result.allCases where result != .done {
      XCTAssertEqual(WristHaptic.sent(result), .failure)
      XCTAssertEqual(WristHaptic.acted(result), .failure)
    }
  }
}
