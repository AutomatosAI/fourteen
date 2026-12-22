// Everything of the person's that the watch keeps, as one value (docs/watch-link.md; PRD-009 US-907 to
// US-909). It changes only by the functions beside it, each a new Wrist: what the iPhone said
// (WristHearing.swift), what was tapped here (WristDoing.swift). What of it may be seen is
// WristShowing.swift's. The three ways things go are here, in one place: everything, the figures, and
// what has been left too long.

import Foundation

/** Something the iPhone must not miss, kept until a note says it was handled. It is kept as the text
    that crosses, so an update that changes the messages can still read what it was. */
struct KeptFact: Codable, Equatable {
  let id: String
  let at: Moment
  let text: String

  var body: LinkBody? {
    guard case .message(let message) = LinkMessage.read(text, from: .watch) else { return nil }
    return message.body
  }
}

/** The others in the room, and when the iPhone said so. */
struct KeptRoom: Codable, Equatable {
  let body: RoomBody
  let at: Moment
}

struct Wrist: Equatable {
  /** The person this is all of; nil when there is nobody, and then all the rest is empty. */
  var mark: String?
  var note: NoteBody?
  /** The workouts that came whole, by the id the note names them by. */
  var workouts: [String: WorkoutBody] = [:]
  var underway: Underway?
  var room: KeptRoom?
  /** Oldest first. */
  var facts: [KeptFact] = []
  /** When the iPhone was last heard from, by the watch's own clock. */
  var lastWord: Moment?
  /** The ids of the context last acted on. The system hands the same one over at every start: it is no
      new word from the iPhone, and what was cleared since must not come back with it. */
  var lastContext: [String] = []

  static let nobody = Wrist()
  static let quietMostMs = Moment(Link.quietDaysMost) * 24 * 60 * 60 * 1_000

  /** Everything goes, facts not yet handled included. `mark` is whoever is here next. */
  func withEverythingGone(for mark: String?) -> Wrist {
    Wrist(mark: mark, lastContext: lastContext)
  }

  /** The person's figures go, with the workouts, the one under way and the face. Their mark and what
      they told the iPhone stay, and nothing shows either. */
  func withFiguresGone() -> Wrist {
    Wrist(mark: mark, facts: facts, lastWord: lastWord, lastContext: lastContext)
  }

  /** The workout under way, unless it has been left too long. */
  func kept(at now: Moment, in zone: TimeZone) -> Underway? {
    underway.flatMap { $0.player.isStale(at: now, in: zone) ? nil : $0 }
  }

  /** The one going now, for either device: not finished, not left too long. While there is one, a start
      is asked about first. */
  func going(at now: Moment, in zone: TimeZone) -> Underway? {
    let live = kept(at: now, in: zone)?.after(.tick, at: now)
    return live?.player.finishedAt == nil ? live : nil
  }

  /** What is left once what was kept too long is gone: a workout left alone, a finished one that was told
      and whose day is over, and everything but the facts after 14 days with no word, which are not
      counted while a workout runs. */
  func tidied(at now: Moment, in zone: TimeZone) -> Wrist {
    var tidy = self
    tidy.underway = kept(at: now, in: zone).flatMap { $0.isDealtWith(at: now, in: zone) ? nil : $0 }
    if tidy.underway == nil { tidy.room = nil }
    let isQuiet = lastWord.map { now - $0 >= Wrist.quietMostMs } ?? false
    return isQuiet && going(at: now, in: zone) == nil ? tidy.withFiguresGone() : tidy
  }

  /** The workouts it has whole, in the note's order. */
  var held: [String] { (note?.workouts ?? []).map(\.id).filter { workouts[$0] != nil } }

  /** The whole of this watch's own context: what it holds, and the workout when it has it. A finished one
      stays for the rest of its day, so an iPhone that was away ends at the right moment. */
  func context(at now: Moment, in zone: TimeZone) -> [LinkBody] { tidied(at: now, in: zone).given }

  /** The same with no look at the clock: what the iPhone was last given. */
  var given: [LinkBody] {
    guard mark != nil else { return [] }
    let holds = LinkBody.held(HeldBody(workouts: held))
    guard let underway, underway.isMine else { return [holds] }
    return [holds, .state(underway.state)]
  }
}

/** How it is kept between launches: one JSON text. After an update, a part this version cannot read
    goes and the rest stays, so what the person told the iPhone is not lost with an old note. */
extension Wrist: Codable {
  private enum Key: String, CodingKey {
    case mark, note, workouts, underway, room, facts, lastWord, lastContext
  }

  init(from decoder: Decoder) throws {
    let held = try decoder.container(keyedBy: Key.self)
    guard let mark = try? held.decode(String.self, forKey: .mark) else {
      self = .nobody
      return
    }
    self.init(
      mark: mark,
      note: try? held.decode(NoteBody.self, forKey: .note),
      workouts: (try? held.decode([String: WorkoutBody].self, forKey: .workouts)) ?? [:],
      underway: try? held.decode(Underway.self, forKey: .underway),
      room: try? held.decode(KeptRoom.self, forKey: .room),
      facts: (try? held.decode([KeptFact].self, forKey: .facts)) ?? [],
      lastWord: try? held.decode(Moment.self, forKey: .lastWord),
      lastContext: (try? held.decode([String].self, forKey: .lastContext)) ?? [])
  }

  func encode(to encoder: Encoder) throws {
    var held = encoder.container(keyedBy: Key.self)
    try held.encodeIfPresent(mark, forKey: .mark)
    try held.encodeIfPresent(note, forKey: .note)
    try held.encode(workouts, forKey: .workouts)
    try held.encodeIfPresent(underway, forKey: .underway)
    try held.encodeIfPresent(room, forKey: .room)
    try held.encode(facts, forKey: .facts)
    try held.encodeIfPresent(lastWord, forKey: .lastWord)
    try held.encode(lastContext, forKey: .lastContext)
  }

  /** What was kept; nobody when it cannot be read at all. */
  static func read(_ text: String?) -> Wrist {
    let data = Data((text ?? "").utf8)
    return (try? JSONDecoder().decode(Wrist.self, from: data)) ?? .nobody
  }

  func text() throws -> String { String(decoding: try JSONEncoder().encode(self), as: UTF8.self) }
}
