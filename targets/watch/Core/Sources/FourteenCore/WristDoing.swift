// What a person does on the watch, and what time does (PRD-009 US-907, US-908; docs/watch-link.md).
// Each gives back a new Wrist and what is left for the link and the session to do, or nothing when it
// cannot be done. The ids are handed in, random, so nothing here is made up twice.

import Foundation

/** What comes of a tap in a workout. */
enum Tapped: Equatable {
  /** This watch has the workout, and it is done. */
  case applied(Heard)
  /** The iPhone has it: ask, and show what comes back. Refused at once when it is out of reach. */
  case ask(ActBody)
  /** There is no workout to act on. */
  case nothing
}

extension Wrist {
  /** The clock read again: at each start of the app, when it comes to the front, and at the workout's
      `nextMoment`. What was kept too long goes, and a step whose clock ran out is left. */
  func ticked(at now: Moment, in zone: TimeZone) -> Heard {
    var next = tidied(at: now, in: zone)
    next.underway = next.underway?.after(.tick, at: now)
    return Heard(wrist: next, tasks: next.news(since: self)).settled(from: self, at: now, in: zone)
  }

  /** A workout started here, in place of any other. nil when the watch does not have it whole. */
  func starting(_ id: String, run: String, at now: Moment, in zone: TimeZone) -> Heard? {
    guard mark != nil, let made = workouts[id] else { return nil }
    return having(.starting(made, run: run, at: now), at: now, in: zone)
  }

  /** Done, Skip, Pause, Resume or Finish, tapped here. */
  func tapped(_ action: PlayerAction, at now: Moment, in zone: TimeZone) -> Tapped {
    guard let held = kept(at: now, in: zone), held.player.finishedAt == nil else { return .nothing }
    guard held.isMine else { return ActBody.asking(action, of: held.run).map(Tapped.ask) ?? .nothing }
    return .applied(having(held.after(action, at: now), at: now, in: zone))
  }

  /** Carry on here is offered only while the iPhone has a workout going and is out of reach. */
  func canCarryOn(at now: Moment, in zone: TimeZone, isInReach: Bool) -> Bool {
    !isInReach && going(at: now, in: zone)?.isMine == false
  }

  /** Carry on here: this watch has the workout from now on. */
  func carryingOn(at now: Moment, in zone: TimeZone) -> Heard? {
    kept(at: now, in: zone)?.carriedOn(at: now).map { having($0, at: now, in: zone) }
  }

  /** Yes or No to "Dry today?", kept until the iPhone has it. nil when it is not being asked. */
  func answeringDry(
    _ answer: DryBody.Answer, id: String, at now: Moment, in zone: TimeZone
  ) -> Heard? {
    guard let day = askedDay(at: now, in: zone) else { return nil }
    return keeping(.dry(DryBody(day: day, answer: answer)), id: id, at: now, in: zone)
  }

  /** The workout is over, and Apple Health has it or would not (`saved`). That is kept with it, and the
      iPhone is told, once, of one this watch had. nil when there is nothing to say of it: it is not over,
      it was thrown away, or this was said before. */
  func tellingFinish(saved: Bool, id: String, at now: Moment, in zone: TimeZone) -> Heard? {
    guard let over = underway, over.player.end?.isKept == true, over.isSaved == nil else { return nil }
    var next = self
    next.underway = over.told(saved: saved)
    guard let body = over.finish(saved: saved) else { return Heard(wrist: next) }
    return next.keeping(body, id: id, at: now, in: zone)
  }

  /** The same with the workout's clock read: a step that ran out before now is left. */
  func withClockRead(at now: Moment, in zone: TimeZone) -> Wrist {
    guard let live = kept(at: now, in: zone) else { return self }
    var read = self
    read.underway = live.after(.tick, at: now)
    return read
  }

  /** With this workout in place of what was under way. One that had ended here and whose finish was not
      told yet, because Apple Health was still saving it, is told now, as not saved: it is never lost, and
      where Apple Health has it after all the iPhone uses that one. Its fact has the run for an id. */
  func with(_ next: Underway, at now: Moment) -> Heard {
    var wrist = self
    wrist.underway = next
    if room?.body.run != next.run { wrist.room = nil }
    guard let before = underway, before.run != next.run, let body = before.finish(saved: false),
      let told = wrist.adding(body, id: before.run, at: now)
    else { return Heard(wrist: wrist) }
    return told
  }

  /** The day "Dry today?" asks about now; nil when there is nothing to ask, or it was answered here. */
  func askedDay(at now: Moment, in zone: TimeZone) -> String? {
    guard isToday(at: now, in: zone), let day = note?.askDry else { return nil }
    let isAnswered = facts.contains {
      if case .dry(let answered) = $0.body { return answered.day == day }
      return false
    }
    return isAnswered ? nil : day
  }

  /** The note is of a day that is over, by the watch's own clock, once this is false. */
  func isToday(at now: Moment, in zone: TimeZone) -> Bool {
    note.map { LocalDay.text(of: now, in: zone) <= $0.day } ?? false
  }

  /** The same, by what a person did here: the iPhone is told of it. */
  private func having(_ next: Underway, at now: Moment, in zone: TimeZone) -> Heard {
    let had = withClockRead(at: now, in: zone).with(next, at: now)
    return Heard(wrist: had.wrist, tasks: had.wrist.news(since: self) + had.tasks)
      .settled(from: self, at: now, in: zone)
  }

  /** The state is sent when this watch has the workout and it is another than the iPhone was sent. */
  private func news(since before: Wrist) -> [WristTask] {
    guard let now = underway, now.isMine, now.state.claim != before.underway?.state.claim else {
      return []
    }
    return [.sendState]
  }

  /** Among the facts for the iPhone, past forty in place of the oldest. */
  private func keeping(
    _ body: LinkBody, id: String, at now: Moment, in zone: TimeZone
  ) -> Heard? {
    adding(body, id: id, at: now)?.settled(from: self, at: now, in: zone)
  }

  private func adding(_ body: LinkBody, id: String, at now: Moment) -> Heard? {
    let message = LinkMessage(id: id, mark: mark, at: now, body: body)
    guard mark != nil, let text = message.text(from: .watch) else { return nil }
    var next = self
    next.facts = Array((facts + [KeptFact(id: id, at: now, text: text)]).suffix(Link.factsMost))
    return Heard(wrist: next, tasks: [.sendFacts([text])])
  }
}
