// The messages between the watch and the iPhone (docs/watch-link.md is the contract). The same as
// src/watch/messages.ts, over the same examples (src/watch/contract, read by both sides' tests): one
// envelope for every kind, carried as one JSON text. `LinkMessage.read` is the one way in: what does
// not fit is dropped, and only its kind may be logged. `text(from:)` is the one way out: nil for
// anything the iPhone would drop.

import Foundation

/** Milliseconds since 1970. Never Int: it has 32 bits on most watches, and a moment needs 41. */
typealias Moment = Int64

enum LinkSide: String {
  case phone
  case watch
}

enum LinkKind: String, Codable, CaseIterable {
  case note, clear, workout, state, room, held, act, pint, dry, finished, answer
}

enum LinkCarrier: String {
  case context
  case messageAndContext = "message_and_context"
  case message
  case userInfo = "user_info"
  case file
  case reply
}

/** What a message holds, by its kind. */
enum LinkBody: Equatable {
  case note(NoteBody)
  case clear
  case workout(WorkoutBody)
  case state(StateBody)
  case room(RoomBody)
  case held(HeldBody)
  case act(ActBody)
  case pint(PintBody)
  case dry(DryBody)
  case finished(FinishedBody)
  case answer(AnswerBody)
}

/** Why a message was dropped. */
enum LinkFault: String {
  case json, version, kind, direction, size, shape
}

/** `kind` is nil for one this version does not know. `mark` is for the clearing, never for a log. */
struct LinkDrop: Equatable {
  let kind: LinkKind?
  let why: LinkFault
  let mark: String?
}

enum LinkRead: Equatable {
  case message(LinkMessage)
  case dropped(LinkDrop)
}

struct LinkMessage: Equatable {
  let id: String
  /** The person signed in on the iPhone; nil only in a clear or an answer with nobody there. */
  let mark: String?
  let at: Moment
  let body: LinkBody

  /** One text the other side sent (`from`), or why it was dropped. */
  static func read(_ text: String, from side: LinkSide) -> LinkRead {
    let long = text.utf16.count
    guard long <= Link.textMost else { return .dropped(LinkDrop(kind: nil, why: .size, mark: nil)) }
    guard let raw = JSONTree(text: text), case .object(let fields) = raw else {
      return .dropped(LinkDrop(kind: nil, why: .json, mark: nil))
    }
    let head = LinkHead(fields)
    let drop = { (why: LinkFault) in LinkRead.dropped(LinkDrop(kind: head.kind, why: why, mark: head.mark)) }
    if head.kind == .clear && side == .phone { return .message(head.clear) }
    guard head.isThisVersion else { return drop(.version) }
    guard let kind = head.kind else { return drop(.kind) }
    guard kind.senders.contains(side) else { return drop(.direction) }
    guard long <= kind.most else { return drop(.size) }
    guard let message = whole(kind, text: text, raw: raw) else { return drop(.shape) }
    return .message(message)
  }

  /** The text to send, or nil when the other side would drop it. */
  func text(from side: LinkSide) -> String? {
    guard let text = try? encoded(), case .message(self) = LinkMessage.read(text, from: side) else {
      return nil
    }
    return text
  }

  private static func whole(_ kind: LinkKind, text: String, raw: JSONTree) -> LinkMessage? {
    switch kind {
    case .note: return opened(text, raw, LinkBody.note)
    case .clear: return opened(text, raw) { (_: ClearBody) in .clear }
    case .workout: return opened(text, raw, LinkBody.workout)
    case .state: return opened(text, raw, LinkBody.state)
    case .room: return opened(text, raw, LinkBody.room)
    case .held: return opened(text, raw, LinkBody.held)
    case .act: return opened(text, raw, LinkBody.act)
    case .pint: return opened(text, raw, LinkBody.pint)
    case .dry: return opened(text, raw, LinkBody.dry)
    case .finished: return opened(text, raw, LinkBody.finished)
    case .answer: return opened(text, raw, LinkBody.answer)
    }
  }

  /** Read whole, within its limits, and with no field left over: what it writes back is what came. */
  private static func opened<Body: LinkContent>(
    _ text: String, _ raw: JSONTree, _ make: (Body) -> LinkBody
  ) -> LinkMessage? {
    guard
      let envelope = try? JSONDecoder().decode(LinkEnvelope<Body>.self, from: Data(text.utf8)),
      envelope.fits,
      let again = try? envelope.text(),
      JSONTree(text: again) == raw
    else { return nil }
    return LinkMessage(
      id: envelope.id, mark: envelope.mark, at: envelope.at, body: make(envelope.body))
  }

  private func encoded() throws -> String {
    switch body {
    case .note(let held): return try envelope(.note, held).text()
    case .clear: return try envelope(.clear, ClearBody()).text()
    case .workout(let held): return try envelope(.workout, held).text()
    case .state(let held): return try envelope(.state, held).text()
    case .room(let held): return try envelope(.room, held).text()
    case .held(let held): return try envelope(.held, held).text()
    case .act(let held): return try envelope(.act, held).text()
    case .pint(let held): return try envelope(.pint, held).text()
    case .dry(let held): return try envelope(.dry, held).text()
    case .finished(let held): return try envelope(.finished, held).text()
    case .answer(let held): return try envelope(.answer, held).text()
    }
  }

  private func envelope<Body: LinkContent>(_ kind: LinkKind, _ held: Body) -> LinkEnvelope<Body> {
    LinkEnvelope(v: Link.version, kind: kind, id: id, mark: mark, at: at, body: held)
  }
}

/** What every message says before its own part. */
private struct LinkEnvelope<Body: LinkContent>: Codable {
  let v: Int
  let kind: LinkKind
  let id: String
  @Nullable var mark: String?
  let at: Moment
  let body: Body

  var fits: Bool {
    let marked = mark.map(Link.isRef) ?? (kind == .clear || kind == .answer)
    return Link.isRef(id) && marked && Link.isMoment(at) && body.fits
  }

  func text() throws -> String {
    let encoder = JSONEncoder()
    encoder.outputFormatting = [.withoutEscapingSlashes]
    return String(decoding: try encoder.encode(self), as: UTF8.self)
  }
}

/** The part of the envelope no version changes, read as far as it goes. */
private struct LinkHead {
  let kind: LinkKind?
  let isThisVersion: Bool
  let id: String
  let mark: String?
  let at: Moment

  init(_ fields: [String: JSONTree]) {
    kind = fields["kind"]?.text.flatMap(LinkKind.init(rawValue:))
    isThisVersion = fields["v"] == .number(Double(Link.version))
    id = fields["id"]?.text.flatMap { Link.isRef($0) ? $0 : nil } ?? ""
    mark = fields["mark"]?.text.flatMap { Link.isRef($0) ? $0 : nil }
    at = fields["at"]?.moment ?? 0
  }

  /** A clear is obeyed whatever its version and whatever else it says; with no mark, all of it goes. */
  var clear: LinkMessage { LinkMessage(id: id, mark: mark, at: at, body: .clear) }
}
