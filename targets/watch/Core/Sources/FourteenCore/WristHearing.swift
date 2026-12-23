// What the watch does with what the iPhone sent (docs/watch-link.md): the one place it is decided what
// is taken, what is kept and what goes. Each function takes the texts as they came, by whichever
// carrier, and gives back a new Wrist and what is left for the link and the session to do. The kind of
// a message that was dropped may be logged, and nothing else of it.

import Foundation

/** What is left to do once a Wrist has changed. */
enum WristTask: Equatable {
  /** The workout this watch was running is gone: its session ends, and nothing of it is saved or sent. */
  case endWorkout
  /** The iPhone has the workout now: say so. */
  case sayItGaveWay
  /** Send the workout under way, as a message. The context has it too. */
  case sendState
  /** Hand the watch's own context over again: it has changed. */
  case renewContext
  /** Hand these to transferUserInfo, in order, but for any still among its outstanding ones. */
  case sendFacts([String])
}

struct Heard: Equatable {
  let wrist: Wrist
  var tasks: [WristTask] = []
  /** For an Ask that came, what to answer it with, followed by the state; for a reply, what the iPhone
      answered. */
  var answer: AnswerBody.Result?
  /** For the log: `kind` and `why` alone. */
  var drops: [LinkDrop] = []
}

extension Wrist {
  /** One text that came by itself: a message, or a file's. */
  func hearing(_ text: String, at now: Moment, in zone: TimeZone) -> Heard {
    taking([LinkMessage.read(text, from: .phone)], at: now, in: zone).settled(from: self, at: now, in: zone)
  }

  /** The iPhone's context, when it comes and again at every start. A clear is obeyed each time; anything
      else of a context acted on before is not looked at twice. */
  func hearing(context texts: [String], at now: Moment, in zone: TimeZone) -> Heard {
    let reads = texts.map { LinkMessage.read($0, from: .phone) }
    let messages = reads.compactMap(\.asMessage)
    let ids = messages.map(\.id)
    let isNew = ids != lastContext || messages.contains { $0.body == .clear }
    let fresh = isNew ? reads : reads.filter { $0.asMessage == nil }
    let heard = taking(fresh, at: now, in: zone)
    guard isNew, !messages.isEmpty else { return heard.settled(from: self, at: now, in: zone) }
    var next = heard.wrist.lacking(reads)
    next.lastContext = ids
    return heard.with(next).settled(from: self, at: now, in: zone)
  }

  /** What came back for an Ask: the answer, and after an act the state. `unread` when it was neither. */
  func hearing(reply texts: [String], at now: Moment, in zone: TimeZone) -> Heard {
    let reads = texts.map { LinkMessage.read($0, from: .phone) }
    var heard = taking(reads, at: now, in: zone)
    if heard.answer == nil { heard.answer = .unread }
    return heard.settled(from: self, at: now, in: zone)
  }

  private func taking(_ reads: [LinkRead], at now: Moment, in zone: TimeZone) -> Heard {
    reads.reduce(Heard(wrist: self)) { heard, read in
      let next: Heard
      switch read {
      case .message(let message): next = heard.wrist.taking(message, at: now, in: zone)
      case .dropped(let drop): next = heard.wrist.dropping(drop)
      }
      return Heard(
        wrist: next.wrist, tasks: heard.tasks + next.tasks, answer: next.answer ?? heard.answer,
        drops: heard.drops + next.drops)
    }
  }

  private func dropping(_ drop: LinkDrop) -> Heard {
    let isOther = drop.saysSomeoneElse(than: Holding(mark: mark, seen: []))
    return Heard(
      wrist: isOther ? withEverythingGone(for: nil) : self,
      answer: drop.kind == .act ? .unread : nil, drops: [drop])
  }

  private func taking(_ message: LinkMessage, at now: Moment, in zone: TimeZone) -> Heard {
    switch message.admission(Holding(mark: mark, seen: [])) {
    case .otherMark, .seen:
      return Heard(wrist: self, answer: message.body.isAct ? .signedOut : nil)
    case .newMark:
      return withEverythingGone(for: message.mark).taken(message, at: now, in: zone)
    case .take:
      return taken(message, at: now, in: zone)
    }
  }

  /** A message for the person here. */
  private func taken(_ message: LinkMessage, at now: Moment, in zone: TimeZone) -> Heard {
    var next = self
    if mark != nil { next.lastWord = now }
    switch message.body {
    case .note(let note): return next.noting(note, at: message.at)
    case .clear: return Heard(wrist: mark == nil ? withEverythingGone(for: nil) : next.withFiguresGone())
    case .workout(let made): return Heard(wrist: next.shelving(made, id: message.id))
    case .state(let state): return next.meeting(state, madeAt: message.at, at: now, in: zone)
    case .room(let room): return Heard(wrist: next.showing(KeptRoom(body: room, at: message.at)))
    case .act(let act): return next.acting(act, askedAt: message.at, at: now, in: zone)
    case .answer(let answer):
      return Heard(wrist: message.mark == mark ? next : self, answer: answer.result)
    case .held, .pint, .dry, .finished: return Heard(wrist: self)
    }
  }
}

extension Wrist {
  /** In place of the last note: facts it names are forgotten, workouts it does not name are deleted, and
      a fact older than the note that it does not name was lost on the way, so it goes again. */
  private func noting(_ note: NoteBody, at made: Moment) -> Heard {
    let named = Set(note.workouts.map(\.id))
    let handled = Set(note.handled)
    var next = self
    next.note = note
    next.workouts = workouts.filter { named.contains($0.key) }
    next.facts = facts.filter { !handled.contains($0.id) }
    let again = next.facts.filter { $0.at < made }.map(\.text)
    return Heard(wrist: next, tasks: again.isEmpty ? [] : [.sendFacts(again)])
  }

  /** A workout the note names is kept; any other is left where it came, to be deleted. */
  private func shelving(_ made: WorkoutBody, id: String) -> Wrist {
    guard let note, note.workouts.contains(where: { $0.id == id }) else { return self }
    var next = self
    next.workouts = workouts.merging([id: made]) { _, new in new }
    return next
  }

  /** The others in this workout's room; of two, the later. */
  private func showing(_ said: KeptRoom) -> Wrist {
    guard said.body.run == underway?.run, said.at >= (room?.at ?? 0) else { return self }
    var next = self
    next.room = said
    return next
  }

  private func meeting(
    _ state: StateBody, madeAt: Moment, at now: Moment, in zone: TimeZone
  ) -> Heard {
    guard !state.player.isStale(at: now, in: zone) else { return Heard(wrist: self) }
    // a last step that ran out while this app was asleep ended the workout then, not now
    let read = withClockRead(at: now, in: zone)
    switch Meeting.between(read.kept(at: now, in: zone), state, at: madeAt) {
    case .nothing: return Heard(wrist: self)
    case .sendBack: return Heard(wrist: read, tasks: [.sendState])
    case .taken(let theirs, let gaveWay):
      let next = read.with(theirs, at: now)
      return Heard(wrist: next.wrist, tasks: (gaveWay ? [.sayItGaveWay] : []) + next.tasks)
    }
  }

  /** What was tapped on the iPhone, for a workout this watch has: applied now, whenever it was tapped. */
  private func acting(
    _ act: ActBody, askedAt: Moment, at now: Moment, in zone: TimeZone
  ) -> Heard {
    if Link.isLate(at: askedAt, now: now) { return Heard(wrist: self, answer: .late) }
    guard let mine = kept(at: now, in: zone), mine.isMine, mine.run == act.run else {
      return Heard(wrist: self, answer: .notHere)
    }
    var next = self
    next.underway = mine.after(act.playerAction, at: now)
    return Heard(wrist: next, answer: .done)
  }

  /** A context is the whole of how things are: with no room in it the room is over, and with no state in
      it the iPhone has no workout. The second holds only for a context whose note was made after the
      workout this watch is showing: one that was on its way when the workout began says nothing of it. */
  fileprivate func lacking(_ reads: [LinkRead]) -> Wrist {
    let kinds = reads.map(\.anyKind)
    guard let note = reads.compactMap(\.asMessage).first(where: { $0.body.isNote }) else { return self }
    var next = self
    if !kinds.contains(.room) { next.room = nil }
    if !kinds.contains(.state), let shown = underway, !shown.isMine, shown.at < note.at {
      next.underway = nil
      next.room = nil
    }
    return next
  }
}

extension Heard {
  func with(_ wrist: Wrist) -> Heard {
    Heard(wrist: wrist, tasks: tasks, answer: answer, drops: drops)
  }

  /** Adds what a change always asks for, whatever made it: the session ended when its workout went, and
      the context handed over again when it says something new. */
  func settled(from before: Wrist, at now: Moment, in zone: TimeZone) -> Heard {
    let wasGoing = before.underway.map { $0.player.finishedAt == nil } ?? false
    let isGone = wasGoing && before.underway?.run != wrist.underway?.run
    // against what was given, not what would be now: a workout put away by the clock left it too
    let isRenewed = before.given != wrist.context(at: now, in: zone)
    let ended: [WristTask] = isGone ? [.endWorkout] : []
    let renewed: [WristTask] = isRenewed ? [.renewContext] : []
    var next = self
    next.tasks = ended + tasks + renewed
    return next
  }
}

extension LinkRead {
  fileprivate var asMessage: LinkMessage? {
    if case .message(let message) = self { return message }
    return nil
  }

  /** Also of one that was dropped: a state this watch cannot read is still a state. */
  fileprivate var anyKind: LinkKind? {
    switch self {
    case .message(let message): return message.body.isNote ? .note : message.body.contextKind
    case .dropped(let drop): return drop.kind
    }
  }
}

extension LinkBody {
  fileprivate var isAct: Bool {
    if case .act = self { return true }
    return false
  }

  fileprivate var isNote: Bool {
    if case .note = self { return true }
    return false
  }

  /** The kinds a context may hold beside the note. */
  fileprivate var contextKind: LinkKind? {
    switch self {
    case .state: return .state
    case .room: return .room
    default: return nil
    }
  }
}
