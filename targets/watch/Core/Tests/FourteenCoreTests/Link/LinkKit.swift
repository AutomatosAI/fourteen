// What the link's tests stand on: a made-up iPhone's texts, a clock and a timer moved by hand, shelves
// in memory, and a state that keeps as little as the rules need. The real one is Core's Wrist, with
// tests of its own. The other Swift files here that are links are the watch app's own (targets/watch/Link),
// so the same source is tested here and compiled into the app.

import Foundation

@testable import FourteenCore

/** Holds what the rules of the link turn on: a mark, facts, one workout of ours, and what is held. */
struct SmallState: LinkState, Codable {
  var mark: String?
  var hasNote = false
  var facts: [String] = []
  var held: [String] = []
  var mine: StateBody?
  var ticks = 0

  static func read(_ text: String?) -> SmallState {
    (try? JSONDecoder().decode(SmallState.self, from: Data((text ?? "").utf8))) ?? SmallState()
  }

  func text() throws -> String { String(decoding: try JSONEncoder().encode(self), as: UTF8.self) }

  var isShown: Bool { hasNote }
  var factTexts: [String] { facts }
  var faceText: String? { hasNote ? "a week" : nil }
  var given: [LinkBody] {
    guard mark != nil else { return [] }
    return [.held(HeldBody(workouts: held))] + (mine.map { [.state($0)] } ?? [])
  }

  func took(context texts: [String], at now: Moment, in zone: TimeZone) -> LinkTook<SmallState> {
    texts.reduce(LinkTook(state: self)) { last, text in
      let next = last.state.took(text, at: now, in: zone)
      return LinkTook(
        state: next.state, work: last.work + next.work, result: next.result ?? last.result,
        drops: last.drops + next.drops)
    }
  }

  func took(reply texts: [String], at now: Moment, in zone: TimeZone) -> LinkTook<SmallState> {
    var took = took(context: texts, at: now, in: zone)
    took.result = took.result ?? .unread
    return took
  }

  func took(_ text: String, at now: Moment, in zone: TimeZone) -> LinkTook<SmallState> {
    switch LinkMessage.read(text, from: .phone) {
    case .dropped(let drop): return LinkTook(state: self, drops: [drop])
    case .message(let message): return took(message)
    }
  }

  func took(clockAt now: Moment, in zone: TimeZone) -> LinkTook<SmallState> {
    var next = self
    next.ticks += 1
    return LinkTook(state: next)
  }

  private func took(_ message: LinkMessage) -> LinkTook<SmallState> {
    let work: [LinkWork] = mine == nil ? [] : [.endWorkout]
    switch message.body {
    case .note(let note):
      var next = message.mark == mark ? self : SmallState(mark: message.mark)
      next.hasNote = true
      next.held = note.workouts.map(\.id).filter(next.held.contains)
      return LinkTook(state: next, work: message.mark == mark ? [] : work)
    case .clear:
      let isEnded = message.mark != nil && message.mark == mark
      return LinkTook(
        state: isEnded ? SmallState(mark: mark, facts: facts) : SmallState(), work: work)
    case .workout:
      guard message.mark == mark else { return LinkTook(state: self) }
      var next = self
      next.held += [message.id]
      return LinkTook(state: next, work: [.renewContext])
    case .act:
      return LinkTook(state: self, result: message.mark == mark ? .done : .signedOut)
    case .answer(let answer): return LinkTook(state: self, result: answer.result)
    default: return LinkTook(state: self)
    }
  }
}

@MainActor
final class MemoryShelf: LinkShelf {
  var text: String?
  /** The next writes that fail. */
  var failing = 0
  private(set) var writes: [String?] = []
  var onWrite: () -> Void = {}

  func read() -> String? { text }

  func write(_ text: String?) -> Bool {
    if failing > 0 {
      failing -= 1
      return false
    }
    writes += [text]
    self.text = text
    onWrite()
    return true
  }
}

/** The clock, the ids, the timers and the log, all by hand. */
@MainActor
final class Bench {
  let wire = FakeWire()
  let store = MemoryShelf()
  let face = MemoryShelf()
  var now: Moment = 1_801_519_500_000
  private(set) var logged: [LinkKind?] = []
  private var timers: [(at: Moment, work: @MainActor () -> Void)] = []
  private var ids = 0
  private var desks: [LinkDesk<SmallState>] = []

  nonisolated static let tom = "mark-of-tom-00000001"
  nonisolated static let ana = "mark-of-ana-00000001"
  nonisolated static let run = "run-0000000000000001"

  /** Kept here too: the wire holds a desk only weakly, as Apple's session does. */
  func desk() -> LinkDesk<SmallState> {
    let desk = LinkDesk<SmallState>(port: port(), store: store, face: face)
    desks += [desk]
    return desk
  }

  func port() -> LinkPort {
    LinkPort(
      wire: wire,
      tools: LinkTools(
        now: { self.now }, zone: { TimeZone(identifier: "Europe/Lisbon")! }, newId: { self.newId() },
        later: { wait, work in self.timers += [(self.now + wait, work)] },
        log: { self.logged += [$0] }))
  }

  func newId() -> String {
    ids += 1
    return "made-here-\(String(format: "%010d", ids))"
  }

  /** So many milliseconds go by, and what was set for them happens. */
  func passes(_ wait: Moment) {
    now += wait
    let due = timers.filter { $0.at <= now }
    timers = timers.filter { $0.at > now }
    due.forEach { $0.work() }
  }

  var isWaitedFor: Bool { !timers.isEmpty }

  func keep(_ state: SmallState) throws { store.text = try state.text() }

  /** One text the iPhone would send. */
  func phone(_ body: LinkBody, mark: String? = Bench.tom, id: String? = nil) throws -> String {
    let message = LinkMessage(id: id ?? newId(), mark: mark, at: now, body: body)
    guard let text = message.text(from: .phone) else { throw Contract.Missing(name: "\(body.kind)") }
    return text
  }

  func fact(mark: String = Bench.tom, id: String = "fact-00000000000001") throws -> String {
    let body = LinkBody.dry(DryBody(day: "2027-02-01", answer: .drink))
    let message = LinkMessage(id: id, mark: mark, at: now, body: body)
    guard let text = message.text(from: .watch) else { throw Contract.Missing(name: "dry") }
    return text
  }

  /** What was sent, read as the iPhone reads it. */
  func read(_ texts: [String]) -> [LinkMessage] {
    texts.compactMap {
      guard case .message(let message) = LinkMessage.read($0, from: .watch) else { return nil }
      return message
    }
  }

  static func note(workouts: [String] = []) -> LinkBody {
    .note(
      NoteBody(
        day: "2027-02-01", look: "night-match", group: NoteBody.Group(id: "g-1", name: "The lads"),
        week: nil, sessions: nil, trainedToday: 0, askDry: nil, voice: false, table: [],
        workouts: workouts.map { NoteBody.ShelfRow(id: $0, as: .book) }, handled: []))
  }

  static let workout = Workout(
    kind: .workout, title: "Squats", minutes: 20, kit: [],
    parts: [
      WorkoutPart(
        part: .main, rounds: 1,
        moves: [Move(name: "Squats", reps: 10, seconds: nil, rest: 0, note: nil)])
    ])

  func state() -> StateBody {
    StateBody(
      run: Bench.run, turn: 1, rev: 0, writer: nil,
      player: Player(
        itemId: nil, type: .strength, workout: Bench.workout, startedAt: now, touchedAt: now,
        index: 0, clock: nil, pausedAt: nil, pausedMs: 0, finishedAt: nil, skipped: [],
        programme: nil))
  }
}
