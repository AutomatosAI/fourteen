// Every way the watch is cleared, and what is kept for the same person (docs/watch-link.md, "Marks, and
// every way of clearing"). A watch can be lost or lent, so each of these is held from both sides: what
// has to be gone, and what must not be.

import XCTest

@testable import FourteenCore

final class WristClearingTests: XCTestCase {
  private let now = MadeUp.now
  private let zone = MadeUp.lisbon

  /** Tom's watch in the middle of a workout, with a dry answer the iPhone has not handled. */
  private func full() throws -> Wrist {
    let training = try MadeUp.training()
    let answered = training.answeringDry(.drink, id: "fact-of-tom-00000001", at: now, in: zone)
    let room = LinkBody.room(
      RoomBody(run: MadeUp.run, live: true, people: [.init(initial: "A", state: .going, step: 1, steps: 3)]))
    let wrist = try XCTUnwrap(answered).wrist
      .hearing(try MadeUp.text(room), at: now, in: zone).wrist
    XCTAssertNotNil(wrist.room)
    XCTAssertEqual(wrist.facts.count, 1)
    return wrist
  }

  private func clear(_ mark: String?, id: String? = nil) throws -> String {
    try MadeUp.text(.clear, mark: mark, id: id)
  }

  /** Nothing of anybody's: only the id of the context it came in, which says nothing. */
  private func assertNothingIsLeft(_ wrist: Wrist, mark: String?, _ what: String) {
    var bare = wrist
    bare.lastWord = nil
    XCTAssertEqual(bare, wrist.withEverythingGone(for: mark), what)
    XCTAssertNil(wrist.face, what)
    XCTAssertEqual(wrist.showing(at: now, in: zone, isInReach: true), .openIPhone, what)
  }

  /** The figures, the workouts, the one under way and the face are gone; the facts and the mark are not. */
  private func assertOnlyFactsAreLeft(_ wrist: Wrist, of before: Wrist, _ what: String) {
    XCTAssertEqual(wrist.mark, before.mark, what)
    XCTAssertEqual(wrist.facts, before.facts, what)
    XCTAssertFalse(wrist.facts.isEmpty, what)
    XCTAssertNil(wrist.note, what)
    XCTAssertTrue(wrist.workouts.isEmpty, what)
    XCTAssertNil(wrist.underway, what)
    XCTAssertNil(wrist.room, what)
    XCTAssertNil(wrist.face, what)
    XCTAssertEqual(wrist.showing(at: now, in: zone, isInReach: true), .openIPhone, what)
    XCTAssertNil(wrist.askedDay(at: now, in: zone), what)
  }

  func testSignedOutLeftOrDeletedTakesEverything() throws {
    let heard = try full().hearing(context: [try clear(nil)], at: now, in: zone)
    assertNothingIsLeft(heard.wrist, mark: nil, "a clear with no mark")
    XCTAssertEqual(heard.tasks, [.endWorkout, .renewContext])
    XCTAssertTrue(heard.wrist.context(at: now, in: zone).isEmpty)
  }

  func testASessionThatEndedByItselfKeepsWhatWasSaid() throws {
    let before = try full()
    let heard = before.hearing(context: [try clear(MadeUp.tom)], at: now, in: zone)
    assertOnlyFactsAreLeft(heard.wrist, of: before, "a clear with the mark")
    XCTAssertEqual(heard.tasks, [.endWorkout, .renewContext])
  }

  func testTheSamePersonBackHasTheirFactsSent() throws {
    let before = try full()
    let gone = before.hearing(context: [try clear(MadeUp.tom)], at: now, in: zone).wrist
    let note = try MadeUp.text(.note(MadeUp.note()), at: now + MadeUp.hour)
    let back = gone.hearing(context: [note], at: now + MadeUp.hour, in: zone)
    XCTAssertEqual(back.wrist.facts, before.facts)
    XCTAssertTrue(back.tasks.contains(.sendFacts(before.facts.map(\.text))))
    XCTAssertNil(back.wrist.askedDay(at: now + MadeUp.hour, in: zone), "it was answered")
  }

  func testSomebodyElsesNoteTakesEverythingFirst() throws {
    let theirs = MadeUp.note(workouts: [MadeUp.legs])
    let heard = try full().hearing(
      context: [try MadeUp.text(.note(theirs), mark: MadeUp.ana)], at: now, in: zone)
    XCTAssertEqual(heard.wrist.mark, MadeUp.ana)
    XCTAssertEqual(heard.wrist.note, theirs)
    XCTAssertTrue(heard.wrist.facts.isEmpty)
    XCTAssertTrue(heard.wrist.workouts.isEmpty, "one with the same id is still not theirs")
    XCTAssertNil(heard.wrist.underway)
    XCTAssertNil(heard.wrist.room)
    XCTAssertEqual(heard.tasks.first, .endWorkout)
    XCTAssertFalse(heard.tasks.contains { if case .sendFacts = $0 { return true } else { return false } })
  }

  func testSomebodyElsesClearLeavesNothingEither() throws {
    let heard = try full().hearing(context: [try clear(MadeUp.ana)], at: now, in: zone)
    assertNothingIsLeft(heard.wrist, mark: MadeUp.ana, "a clear with another mark")
  }

  func testANoteOfALaterVersionWithAnotherMarkTakesEverything() throws {
    let later = """
      {"v":2,"kind":"note","id":"id-of-a-later-note-1","mark":"\(MadeUp.ana)","at":1,"body":{"more":1}}
      """
    let heard = try full().hearing(context: [later], at: now, in: zone)
    assertNothingIsLeft(heard.wrist, mark: nil, "a note it cannot read, of somebody else")
    XCTAssertEqual(heard.drops.map(\.why), [.version])
    let same = later.replacingOccurrences(of: MadeUp.ana, with: MadeUp.tom)
    let before = try full()
    XCTAssertEqual(before.hearing(context: [same], at: now, in: zone).wrist, before, "the last note stays")
  }

  func testAClearOfAnyVersionIsObeyed() throws {
    let later = """
      {"v":9,"kind":"clear","id":"id-of-a-later-clear","mark":null,"at":1,"more":[1]}
      """
    let heard = try full().hearing(context: [later], at: now, in: zone)
    assertNothingIsLeft(heard.wrist, mark: nil, "a clear of a later version")
  }

  // Two clears whose ids cannot be read are alike, and the second is obeyed all the same.
  func testAClearIsObeyedEachTimeItIsRead() throws {
    let text = #"{"v":1,"kind":"clear","mark":null}"#
    var wrist = try full()
    wrist.lastContext = [""]
    let heard = wrist.hearing(context: [text], at: now, in: zone)
    assertNothingIsLeft(heard.wrist, mark: nil, "a clear with the ids of the last context")
  }

  func testFourteenDaysWithNoWord() throws {
    let before = try XCTUnwrap(
      try MadeUp.wrist().answeringDry(.dry, id: "fact-of-tom-00000001", at: now, in: zone)
    ).wrist
    let last = now + 14 * MadeUp.day
    XCTAssertEqual(before.ticked(at: last - 1, in: zone).wrist, before)
    let quiet = before.ticked(at: last, in: zone)
    assertOnlyFactsAreLeft(quiet.wrist, of: before, "14 days with no word")
    XCTAssertEqual(before.showing(at: last, in: zone, isInReach: false), .openIPhone, "nor before a tick")
    XCTAssertEqual(quiet.tasks, [.renewContext])
  }

  // The system hands the last context over at every start: that is no word from the iPhone, and what
  // went after 14 days does not come back with it.
  func testAnOldContextIsNoWordAndBringsNothingBack() throws {
    let context = [try MadeUp.text(.note(MadeUp.note()))]
    let first = Wrist.nobody.hearing(context: context, at: now, in: zone).wrist
    let later = now + 10 * MadeUp.day
    let again = first.hearing(context: context, at: later, in: zone)
    XCTAssertEqual(again, Heard(wrist: first))
    let quiet = again.wrist.ticked(at: now + 14 * MadeUp.day, in: zone).wrist
    XCTAssertNil(quiet.note)
    let started = quiet.hearing(context: context, at: now + 15 * MadeUp.day, in: zone).wrist
    XCTAssertEqual(started, quiet)
    let word = try MadeUp.text(.note(MadeUp.note(day: "2027-02-16")), at: now + 15 * MadeUp.day)
    let back = quiet.hearing(context: [word], at: now + 15 * MadeUp.day, in: zone).wrist
    XCTAssertNotNil(back.note)
  }

  func testFourteenDaysAreNotCountedWhileAWorkoutRuns() throws {
    let start = now + 14 * MadeUp.day - MadeUp.minute
    let begun = try XCTUnwrap(
      try MadeUp.wrist().starting(MadeUp.legs, run: MadeUp.run, at: start, in: zone)).wrist
    let later = start + 30 * MadeUp.minute
    let running = begun.ticked(at: later, in: zone).wrist
    XCTAssertNotNil(running.note)
    XCTAssertNotNil(running.underway)
    let finished = try XCTUnwrap(running.tapped(.finish, at: later, in: zone).heard).wrist
    let told = try XCTUnwrap(
      finished.tellingFinish(saved: true, id: "fact-of-tom-00000002", at: later, in: zone)).wrist
    let after = told.ticked(at: later, in: zone).wrist
    XCTAssertNil(after.note)
    XCTAssertEqual(after.facts.map(\.id), ["fact-of-tom-00000002"], "its finish is still sent")
  }

  func testNothingOfAWorkoutEndedByAClearIsTold() throws {
    let finished = try XCTUnwrap(
      try MadeUp.training().tapped(.finish, at: now + 30 * MadeUp.minute, in: zone).heard).wrist
    for mark in [nil, MadeUp.tom] {
      let cleared = finished.hearing(context: [try clear(mark)], at: now, in: zone).wrist
      XCTAssertNil(cleared.tellingFinish(saved: true, id: "fact-of-tom-00000003", at: now, in: zone))
      XCTAssertNil(cleared.starting(MadeUp.legs, run: MadeUp.run, at: now, in: zone))
    }
  }

  // An iPhone that signed Tom out may still have a workout, a room or a state of his on the way.
  func testWhatComesLateForSomebodyWhoIsGoneIsNotTaken() throws {
    let gone = try full().hearing(context: [try clear(nil)], at: now, in: zone).wrist
    let late: [LinkBody] = [.workout(MadeUp.made), MadeUp.state(MadeUp.player())]
    for body in late {
      XCTAssertEqual(gone.hearing(try MadeUp.text(body), at: now, in: zone), Heard(wrist: gone))
    }
    let act = LinkBody.act(ActBody(run: MadeUp.run, action: .pause, step: nil))
    let asked = gone.hearing(try MadeUp.text(act), at: now, in: zone)
    XCTAssertEqual(asked, Heard(wrist: gone, answer: .signedOut))
  }

  func testWhatIsKeptComesBackAsItWasAndAnOldNoteTakesNoFactWithIt() throws {
    let before = try full()
    XCTAssertEqual(Wrist.read(try before.text()), before)
    XCTAssertEqual(Wrist.read(nil), .nobody)
    XCTAssertEqual(Wrist.read("not JSON"), .nobody)
    let older = try before.text().replacingOccurrences(of: "\"trainedToday\"", with: "\"trained\"")
    let read = Wrist.read(older)
    XCTAssertNil(read.note)
    XCTAssertEqual(read.facts, before.facts)
    XCTAssertEqual(read.mark, before.mark)
  }
}
