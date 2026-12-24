// What the watch does with a note, a workout, a room and an Ask, and which facts it goes on keeping
// (docs/watch-link.md).

import XCTest

@testable import FourteenCore

final class WristHearingTests: XCTestCase {
  private let now = MadeUp.now
  private let zone = MadeUp.lisbon

  private func hearing(_ wrist: Wrist, _ body: LinkBody, at: Moment? = nil) throws -> Heard {
    wrist.hearing(try MadeUp.text(body, at: at ?? now), at: now, in: zone)
  }

  func testAWorkoutTheNoteNamesIsKeptAndSaidToBeHeld() throws {
    let note = try MadeUp.text(.note(MadeUp.note()))
    let noted = Wrist.nobody.hearing(context: [note], at: now, in: zone)
    XCTAssertEqual(noted.tasks, [.renewContext])
    XCTAssertEqual(noted.wrist.context(at: now, in: zone), [.held(HeldBody(workouts: []))])
    let arms = try MadeUp.text(.workout(MadeUp.made), id: MadeUp.arms)
    let heard = noted.wrist.hearing(arms, at: now, in: zone)
    XCTAssertEqual(heard.tasks, [.renewContext])
    XCTAssertEqual(heard.wrist.held, [MadeUp.arms])
    let again = heard.wrist.hearing(arms, at: now, in: zone)
    XCTAssertEqual(again.tasks, [])
    let unknown = try MadeUp.text(.workout(MadeUp.made), id: "workout-nobody-named")
    XCTAssertEqual(heard.wrist.hearing(unknown, at: now, in: zone).wrist, heard.wrist)
  }

  func testAWorkoutTheNoteNoLongerNamesIsDeleted() throws {
    let note = MadeUp.note(workouts: [MadeUp.arms])
    let context = [try MadeUp.text(.note(note), at: now + 1)]
    let heard = try MadeUp.wrist().hearing(context: context, at: now + 1, in: zone)
    XCTAssertEqual(Array(heard.wrist.workouts.keys), [MadeUp.arms])
    XCTAssertEqual(heard.tasks, [.renewContext])
  }

  func testAFactIsKeptUntilANoteSaysItWasHandled() throws {
    let id = "fact-of-tom-00000001"
    let answered = try XCTUnwrap(
      try MadeUp.wrist().answeringDry(.dry, id: id, at: now, in: zone))
    let text = try XCTUnwrap(answered.wrist.facts.first?.text)
    XCTAssertEqual(answered.tasks, [.sendFacts([text])])
    let older = [try MadeUp.text(.note(MadeUp.note()), at: now - 1)]
    let crossed = answered.wrist.hearing(context: older, at: now, in: zone)
    XCTAssertEqual(crossed.tasks, [], "a note made before it says nothing of it")
    let lost = [try MadeUp.text(.note(MadeUp.note()), at: now + 1)]
    let again = answered.wrist.hearing(context: lost, at: now + 1, in: zone)
    XCTAssertEqual(again.tasks, [.sendFacts([text])], "sent again, with the same id")
    let handled = MadeUp.note(askDry: nil, handled: [id])
    let done = [try MadeUp.text(.note(handled), at: now + 2)]
    let over = again.wrist.hearing(context: done, at: now + 2, in: zone)
    XCTAssertTrue(over.wrist.facts.isEmpty)
    XCTAssertEqual(over.tasks, [])
  }

  func testTheOldestFactGoesPastForty() throws {
    var wrist = try MadeUp.wrist()
    wrist.facts = (1...Link.factsMost).map { KeptFact(id: "fact-\($0)", at: 0, text: "") }
    let next = try XCTUnwrap(
      wrist.answeringDry(.dry, id: "fact-of-tom-00000001", at: now, in: zone)).wrist
    XCTAssertEqual(next.facts.count, Link.factsMost)
    XCTAssertEqual(next.facts.first?.id, "fact-2")
    XCTAssertEqual(next.facts.last?.id, "fact-of-tom-00000001")
  }

  func testAnActIsAppliedNowByTheDeviceThatHasTheWorkout() throws {
    let training = try MadeUp.training()
    let done = LinkBody.act(ActBody(run: MadeUp.run, action: .done, step: 0))
    let first = try hearing(training, done, at: now - 5_000)
    XCTAssertEqual(first.answer, .done)
    XCTAssertEqual(first.tasks, [.renewContext])
    XCTAssertEqual(first.wrist.underway?.player.clock, now, "at the owner's own moment")
    XCTAssertEqual(first.wrist.underway?.state.rev, 1)
    let second = try hearing(first.wrist, done)
    XCTAssertEqual(second, Heard(wrist: first.wrist, answer: .done), "a second press changes nothing")
  }

  func testAnActItCannotDo() throws {
    let training = try MadeUp.training()
    let pause = LinkBody.act(ActBody(run: MadeUp.run, action: .pause, step: nil))
    let late = try hearing(training, pause, at: now - Link.askLateMs - 1)
    XCTAssertEqual(late, Heard(wrist: training, answer: .late))
    let other = LinkBody.act(ActBody(run: MadeUp.otherRun, action: .pause, step: nil))
    XCTAssertEqual(try hearing(training, other), Heard(wrist: training, answer: .notHere))
    let following = try MadeUp.following()
    XCTAssertEqual(try hearing(following, pause), Heard(wrist: following, answer: .notHere))
    let none = try MadeUp.wrist()
    XCTAssertEqual(try hearing(none, pause).answer, .notHere)
    let theirs = try MadeUp.text(pause, mark: MadeUp.ana)
    XCTAssertEqual(training.hearing(theirs, at: now, in: zone), Heard(wrist: training, answer: .signedOut))
    let later = try MadeUp.text(pause).replacingOccurrences(of: "\"v\":1", with: "\"v\":2")
    XCTAssertEqual(training.hearing(later, at: now, in: zone).answer, .unread)
  }

  func testAReplyIsItsAnswerAndTheStateAfterIt() throws {
    let following = try MadeUp.following()
    let paused = MadeUp.player().after(.pause, at: now)
    let reply = [
      try MadeUp.text(.answer(AnswerBody(result: .done))),
      try MadeUp.text(MadeUp.state(paused, rev: 1)),
    ]
    let heard = following.hearing(reply: reply, at: now, in: zone)
    XCTAssertEqual(heard.answer, .done)
    XCTAssertEqual(heard.wrist.underway?.player, paused)
    XCTAssertEqual(following.hearing(reply: [], at: now, in: zone).answer, .unread)
    let nobody = try MadeUp.text(.answer(AnswerBody(result: .signedOut)), mark: nil)
    let signedOut = following.hearing(reply: [nobody], at: now, in: zone)
    XCTAssertEqual(signedOut, Heard(wrist: following, answer: .signedOut))
  }

  func testTheRoomIsThisWorkoutsAndTheLatest() throws {
    let training = try MadeUp.training()
    let room = { (run: String, step: Int) in
      LinkBody.room(
        RoomBody(run: run, live: true, people: [.init(initial: "A", state: .going, step: step, steps: 3)]))
    }
    let first = try hearing(training, room(MadeUp.run, 2), at: now).wrist
    XCTAssertEqual(first.room?.body.people.first?.step, 2)
    XCTAssertEqual(try hearing(first, room(MadeUp.run, 1), at: now - 1).wrist.room, first.room)
    XCTAssertEqual(try hearing(first, room(MadeUp.otherRun, 1), at: now + 1).wrist.room, first.room)
    let without = [try MadeUp.text(.note(MadeUp.note()), at: now + 2)]
    let over = first.hearing(context: without, at: now + 2, in: zone).wrist
    XCTAssertNil(over.room, "a context without it: the room is over")
    XCTAssertNotNil(over.underway, "and the workout this watch has goes on")
    let beside = [
      try MadeUp.text(.note(MadeUp.note()), at: now + 3), try MadeUp.text(room(MadeUp.run, 3), at: now + 3),
    ]
    let both = over.hearing(context: beside, at: now + 3, in: zone).wrist
    XCTAssertEqual(both.room?.body.people.first?.step, 3, "a room with no state: this watch has that")
    XCTAssertEqual(both.underway, over.underway)
  }

  func testAContextWithNoStateEndsAWorkoutTheIPhoneHad() throws {
    let begun = now + 10 * MadeUp.minute
    let wrist = try MadeUp.wrist()
    let state = try MadeUp.text(MadeUp.state(MadeUp.player(at: begun)), at: begun)
    let shown = wrist.hearing(state, at: begun, in: zone).wrist
    let onItsWay = [try MadeUp.text(.note(MadeUp.note()), at: begun - 1)]
    let kept = shown.hearing(context: onItsWay, at: begun + 1, in: zone).wrist
    XCTAssertNotNil(kept.underway, "a note made before it began says nothing of it")
    let after = try MadeUp.text(.note(MadeUp.note()), at: begun + 2)
    let over = kept.hearing(context: [after], at: begun + 2, in: zone)
    XCTAssertNil(over.wrist.underway)
    XCTAssertEqual(over.tasks, [.endWorkout])
    let unread = state.replacingOccurrences(of: "\"v\":1", with: "\"v\":2")
    let still = kept.hearing(context: [after, unread], at: begun + 2, in: zone).wrist
    XCTAssertNotNil(still.underway, "one it cannot read is still one")
  }
}
