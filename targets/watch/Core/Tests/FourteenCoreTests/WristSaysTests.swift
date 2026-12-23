// What the wrist says of a workout's step and of its end (StepSays.swift, Finishing.swift), and the score
// with a dry day already in it: the words, which are Words.swift's, and when each is there.

import XCTest

@testable import FourteenCore

final class StepSaysTests: XCTestCase {
  private let now = MadeUp.now
  private let zone = MadeUp.lisbon

  private func says(_ wrist: Wrist, at moment: Moment) throws -> StepSays {
    let screen = try XCTUnwrap(wrist.showing(at: moment, in: zone, isInReach: true).screen)
    return StepSays(screen, at: moment)
  }

  /** Squats (10), rest 30, plank 40 s, rest 20, lunges (8). */
  func testEachStepOfAWorkout() throws {
    let begun = try MadeUp.training()
    let squats = try says(begun, at: now)
    XCTAssertEqual(squats.title, "Squats")
    XCTAssertEqual(squats.count, "10")
    XCTAssertEqual(squats.spoken, "10 reps.")
    XCTAssertTrue(squats.isWrittenByAI, "a coach's")

    let resting = try XCTUnwrap(begun.tapped(.done(step: 0), at: now, in: zone).heard).wrist
    let rest = try says(resting, at: now + 6_000)
    XCTAssertEqual(rest.title, Words.rest)
    XCTAssertEqual(rest.count, "0:24")
    XCTAssertEqual(rest.after, Words.next(move: "Plank"))
    XCTAssertEqual(rest.spoken, "24 seconds left. Next: Plank.")
    XCTAssertFalse(rest.isWrittenByAI, "nobody wrote a rest")

    let plank = try says(resting, at: now + 31_000)
    XCTAssertEqual(plank.title, "Plank")
    XCTAssertEqual(plank.count, "0:39")
    XCTAssertEqual(plank.after.plain, Words.thenRest)
  }

  func testTheLastMoveAndOneWithNoRestAfterIt() throws {
    let moves = [
      Move(name: "Plank", reps: nil, seconds: 125, rest: 0, note: nil),
      Move(name: "Easy run", reps: nil, seconds: 1_800, rest: 0, note: nil),
    ]
    let workout = Workout(
      kind: .workout, title: "Two", minutes: 35, kit: [],
      parts: [WorkoutPart(part: .main, rounds: 1, moves: moves)])
    let made = WorkoutBody(
      itemId: nil, type: .run, writer: .app, programme: nil, workout: workout)
    let wrist = try MadeUp.wrist().hearing(
      try MadeUp.text(MadeUp.state(.starting(made, at: now), writer: .app)), at: now, in: zone
    ).wrist
    let first = try says(wrist, at: now)
    XCTAssertEqual(first.count, "2:05")
    XCTAssertEqual(first.spoken, "2 minutes 5 seconds left. Then: Easy run.")
    XCTAssertFalse(first.isWrittenByAI, "the app's own")
    let last = try says(wrist, at: now + 125_000)
    XCTAssertEqual(last.count, "30:00")
    XCTAssertEqual(last.after.plain, Words.last)
    XCTAssertEqual(last.spoken, "30 minutes left. Last one.")
  }
}

final class FinishingTests: XCTestCase {
  private let zone = MadeUp.lisbon

  private func finished(after minutes: Moment, of wrist: Wrist? = nil) throws -> (Wrist, Moment) {
    let end = MadeUp.now + minutes * MadeUp.minute
    let training = try wrist ?? MadeUp.training()
    return (try XCTUnwrap(training.tapped(.finish, at: end, in: zone).heard).wrist, end)
  }

  func testItIsSaidForTenMinutes() throws {
    let (wrist, end) = try finished(after: 32)
    XCTAssertEqual(
      wrist.finishing(at: end, in: zone), Finishing(run: MadeUp.run, end: .counts(minutes: 32)))
    XCTAssertNotNil(wrist.finishing(at: end + 9 * MadeUp.minute, in: zone))
    XCTAssertNil(wrist.finishing(at: end + 10 * MadeUp.minute, in: zone))
    XCTAssertNil(try MadeUp.training().finishing(at: MadeUp.now, in: zone), "one that is going")
    XCTAssertNil(Wrist.nobody.finishing(at: end, in: zone))
  }

  func testWhatIsSaid() {
    let whole = WorkoutEnd.counts(minutes: 32)
    XCTAssertEqual(
      FinishSays(whole, saved: true), .done(took: "32 minutes.", then: Words.todaysSession))
    XCTAssertEqual(FinishSays(whole, saved: nil), .done(took: "32 minutes.", then: Words.saving))
    XCTAssertEqual(FinishSays(whole, saved: false), .done(took: "32 minutes.", then: Words.notSaved))
    for saved in [nil, true, false] {
      XCTAssertEqual(FinishSays(.short(minutes: 14), saved: saved), .fact(Words.short(14)))
      XCTAssertEqual(FinishSays(.thrownAway, saved: saved), .fact(Words.thrownAway))
    }
    XCTAssertEqual(
      Words.short(14).plain, "14 minutes. Under 20 doesn’t count for the week.")
  }
}

final class ScoreTests: XCTestCase {
  private let now = MadeUp.now
  private let zone = MadeUp.lisbon
  private let id = "fact-of-tom-00000001"

  private func score(_ wrist: Wrist) -> [Int?] {
    let page = wrist.showing(at: now, in: zone, isInReach: false).pages?.figures?.week?.score
    return [page, wrist.face?.week?.score]
  }

  func testADryDayIsInTheScoreAtOnceAndOnce() throws {
    let wrist = try MadeUp.wrist()
    let dry = try XCTUnwrap(wrist.answeringDry(.dry, id: id, at: now, in: zone)).wrist
    XCTAssertEqual(score(dry), [11, 11], "on the page and on the face")
    let drink = try XCTUnwrap(wrist.answeringDry(.drink, id: id, at: now, in: zone)).wrist
    XCTAssertEqual(score(drink), [10, 10])
    // the iPhone has it: its own figure counts it, and it asks no more
    let handled = try dry.hearing(
      context: [MadeUp.text(.note(MadeUp.note(askDry: nil, handled: [id])))], at: now, in: zone
    ).wrist
    XCTAssertEqual(score(handled), [10, 10], "what the iPhone says, and nothing beside it")
  }
}

final class ComesUpTests: XCTestCase {
  private let run = MadeUp.run

  func testOneAtATimeAndEachOnce() {
    let over = Finishing(run: MadeUp.otherRun, end: .short(minutes: 14))
    let all = ToSay(gaveWay: true, ended: over, run: run, isAskDue: true, trouble: .failed)
    XCTAssertEqual(Seen().next(of: all), .gaveWay)
    var said = all
    said.gaveWay = false
    var seen = Seen()
    for wanted in [ComesUp.ended(over), .askHealth(run: run), .trouble(.failed, run: run)] {
      XCTAssertEqual(seen.next(of: said), wanted)
      seen = seen.having(wanted)
    }
    XCTAssertNil(seen.next(of: said))
    said.run = MadeUp.otherRun
    XCTAssertEqual(seen.next(of: said), .askHealth(run: MadeUp.otherRun), "another workout")
  }

  func testNothingOfAWorkoutThatIsGone() {
    XCTAssertNil(Seen().next(of: ToSay(isAskDue: true, trouble: .anotherApp)))
    XCTAssertNil(Seen().next(of: ToSay()))
  }
}
