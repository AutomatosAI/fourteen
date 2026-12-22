// Typed messages over the wire, and the rules of each carrier (docs/watch-link.md, "Every message at a
// glance"). An Ask is a type of its own, and there is no way here to queue one: it is asked now of an
// iPhone that is near, or refused. Only a fact goes into the system's queue. A message that would not
// fit is not sent, and its kind alone is logged.

import Foundation

#if canImport(FourteenCore)
  @testable import FourteenCore
#endif

/** What is asked of the iPhone and answered now, or not at all. */
enum LinkAsk: Equatable {
  case act(ActBody)
  case pint(PintBody)

  var body: LinkBody {
    switch self {
    case .act(let act): return .act(act)
    case .pint(let pint): return .pint(pint)
    }
  }
}

/** What came of one. */
enum LinkAsked: Equatable {
  case answered(AnswerBody.Result)
  /** The iPhone was not near, so nothing was asked. */
  case away
  /** It was asked and nothing came back: whether it was done is not known. Look on the iPhone. */
  case silent
  /** The same one is still waiting for its answer: it is not asked twice. */
  case alreadyAsked
}

/** What the port is given: the clock, ids, a timer and the log, so a test can hold each. */
struct LinkTools {
  var now: @MainActor () -> Moment
  var zone: @MainActor () -> TimeZone
  var newId: @MainActor () -> String
  /** Does something after so many milliseconds. */
  var later: @MainActor (Moment, @escaping @MainActor () -> Void) -> Void
  /** A dropped or unsent message: its kind, and no way to say more. nil for one not known. */
  var log: @MainActor (LinkKind?) -> Void
}

@MainActor
struct LinkPort {
  let wire: LinkWire
  let tools: LinkTools

  /** The whole context, or none of it: one with a part left out would say what is not so. */
  func put(_ bodies: [LinkBody], mark: String?) -> Bool {
    let texts = bodies.compactMap { text(of: $0, mark: mark) }
    return texts.count == bodies.count && wire.put(context: texts)
  }

  /** The workout under way, now. Never kept: the context has it too. */
  func say(state: StateBody, mark: String?) {
    guard wire.isNear, let text = text(of: .state(state), mark: mark) else { return }
    wire.say(text)
  }

  /** Into the system's queue, but for those already in it. Anything but this person's fact is left out. */
  func hand(facts texts: [String], mark: String?) {
    let going = wire.factsGoing
    texts.filter { !going.contains($0) && isFact($0, of: mark) }.forEach { wire.hand(fact: $0) }
  }

  func reply(_ result: AnswerBody.Result, with state: StateBody?, mark: String?) -> [String] {
    let answer = LinkBody.answer(AnswerBody(result: result))
    let bodies: [LinkBody] = state.map { [answer, .state($0)] } ?? [answer]
    return bodies.compactMap { text(of: $0, mark: mark) }
  }

  /** The texts that came back within the time an answer is waited for. `slow` is called when it is
      taking long. Never asked again: a second try is a second press. */
  func ask(
    _ what: LinkAsk, mark: String?, slow: @escaping @MainActor () -> Void
  ) async -> LinkReply {
    guard wire.isNear else { return .away }
    guard let text = text(of: what.body, mark: mark) else { return .unsent }
    return await withCheckedContinuation { waiting in
      let once = Once { waiting.resume(returning: $0) }
      tools.later(LinkPort.slowMs) { if !once.isDone { slow() } }
      tools.later(Link.askWaitMs) { once.finish(.silent) }
      wire.ask(text) { texts in
        once.finish(texts.map(LinkReply.came) ?? (wire.isNear ? .silent : .away))
      }
    }
  }

  static let slowMs: Moment = 5_000

  private func text(of body: LinkBody, mark: String?) -> String? {
    let message = LinkMessage(id: tools.newId(), mark: mark, at: tools.now(), body: body)
    if let text = message.text(from: .watch) { return text }
    tools.log(body.kind)
    return nil
  }

  private func isFact(_ text: String, of mark: String?) -> Bool {
    guard case .message(let message) = LinkMessage.read(text, from: .watch) else { return false }
    return message.mark == mark && message.body.kind.carrier == .userInfo
  }
}

enum LinkReply: Equatable {
  case came([String])
  case away
  case silent
  /** It did not fit, so it was never sent. */
  case unsent
}

/** One answer and no more: the reply, the failure or the end of the wait, whichever is first. */
@MainActor
private final class Once {
  private(set) var isDone = false
  private let tell: (LinkReply) -> Void

  init(_ tell: @escaping (LinkReply) -> Void) {
    self.tell = tell
  }

  func finish(_ reply: LinkReply) {
    guard !isDone else { return }
    isDone = true
    tell(reply)
  }
}

extension LinkBody {
  var kind: LinkKind {
    switch self {
    case .note: return .note
    case .clear: return .clear
    case .workout: return .workout
    case .state: return .state
    case .room: return .room
    case .held: return .held
    case .act: return .act
    case .pint: return .pint
    case .dry: return .dry
    case .finished: return .finished
    case .answer: return .answer
    }
  }
}
