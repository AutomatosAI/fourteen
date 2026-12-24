// The watch's end of the link (PRD-009 US-909; docs/watch-link.md). Whatever comes, and whatever is
// tapped, goes the same way: what is kept changes, that is written down and the face put right, the
// screens see it, and only then is anything sent. So a clear has cleared everything before a word of it
// is answered, and a fact is in the watch's own store before the system is given it.
//
// Nothing may be drawn before the iPhone's last context has been read: a sign-out may be waiting in it.
// Until then `state` is nil.

import Foundation
import Observation

#if canImport(FourteenCore)
  @testable import FourteenCore
#endif

/** Where one text is kept: what was written last, or nothing. */
@MainActor
protocol LinkShelf: AnyObject {
  func read() -> String?
  /** nil takes it away. False when it could not be written. */
  func write(_ text: String?) -> Bool
}

@MainActor
@Observable
final class LinkDesk<State: LinkState> {
  /** What the screens draw; nil until it may be drawn. */
  private(set) var state: State?
  private(set) var isNear = false
  /** An Ask has been waiting for five seconds. */
  private(set) var isStillTrying = false
  /** The iPhone's workout stood over this watch's: said once, until `seenItGaveWay`. */
  private(set) var gaveWay = false

  /** The workout running here is to end now, unsaved: a clear came, or the iPhone's stands. */
  @ObservationIgnored var endWorkout: @MainActor () -> Void = {}
  /** What may be drawn is another, or may be drawn for the first time. Before anything of it is sent. */
  @ObservationIgnored var changed: @MainActor () -> Void = {}

  @ObservationIgnored private let port: LinkPort
  @ObservationIgnored private let store: LinkShelf
  @ObservationIgnored private let face: LinkShelf
  @ObservationIgnored private var kept: State
  @ObservationIgnored private var isStarted = false
  @ObservationIgnored private var owesContext = false
  @ObservationIgnored private var triesLeft = 5
  @ObservationIgnored private var asking: [LinkAsk] = []

  init(port: LinkPort, store: LinkShelf, face: LinkShelf) {
    self.port = port
    self.store = store
    self.face = face
    kept = State.read(store.read())
  }

  /** Once, at the app's start, whatever started it. */
  func start() {
    guard !isStarted else { return }
    isStarted = true
    open()
  }

  /** The app came to the front: the context is read again, and what was kept too long goes. */
  func front() {
    guard isStarted else { return start() }
    if state == nil { open() } else { catchUp() }
  }

  /** The clock read again, at the moment something happens by itself. */
  func tick() {
    guard state != nil else { return }
    settle(kept.took(clockAt: port.tools.now(), in: port.tools.zone()))
  }

  /** What a person did here. False when it could not be done. */
  @discardableResult
  func change(_ how: (State, Moment, TimeZone) -> LinkTook<State>?) -> Bool {
    guard state != nil, let took = how(kept, port.tools.now(), port.tools.zone()) else { return false }
    settle(took)
    return true
  }

  func newId() -> String { port.tools.newId() }
  var now: Moment { port.tools.now() }
  var zone: TimeZone { port.tools.zone() }

  func seenItGaveWay() { gaveWay = false }

  /** Asked now, once, or refused now. */
  func ask(_ what: LinkAsk) async -> LinkAsked {
    guard let mark = kept.mark, state?.isShown == true else { return .answered(.signedOut) }
    guard !asking.contains(what) else { return .alreadyAsked }
    asking += [what]
    let reply = await port.ask(what, mark: mark) { [weak self] in self?.isStillTrying = true }
    asking = asking.filter { $0 != what }
    if asking.isEmpty { isStillTrying = false }
    switch reply {
    case .away: return .away
    case .silent: return .silent
    case .unsent: return .answered(.unread)
    case .came(let texts):
      // somebody else's by now: what came back is not theirs to be told
      guard kept.mark == mark else { return .answered(.signedOut) }
      let took = kept.took(reply: texts, at: port.tools.now(), in: port.tools.zone())
      settle(took)
      return .answered(took.result ?? .unread)
    }
  }

  /** The system woke the app for what is waiting: done when all of it has been taken in, or it is too
      long. This is how a clear reaches the watch face with the app closed. */
  func takeWhatIsWaiting() async {
    start()
    for _ in 0..<LinkDesk.waitTurns where state == nil || port.wire.isMoreComing {
      await turn()
    }
    // one more: the last of it may be handed over by the system and not taken in yet
    await turn()
  }

  private func turn() async {
    await withCheckedContinuation { waiting in
      port.tools.later(LinkDesk.waitMs) { waiting.resume() }
    }
  }

  private static var waitTurns: Int { 40 }
  private static var waitMs: Moment { 250 }
  private static var againMs: Moment { 2_000 }
}

extension LinkDesk {
  private func open() {
    port.wire.open { [weak self] in self?.hear($0) }
  }

  private func hear(_ heard: WireHeard) {
    switch heard {
    case .opened: opened()
    case .notOpened: tryAgain()
    case .context(let texts): take(context: texts)
    case .said(let texts, let reply): said(texts, reply)
    case .file(let text): file(text)
    case .near:
      isNear = port.wire.isNear
      if owesContext { renewContext() }
    }
  }

  /** A sign-out may be waiting unread, so nothing is drawn meanwhile. A few times by itself, and then
      each time the app comes to the front. */
  private func tryAgain() {
    guard state == nil, triesLeft > 0 else { return }
    triesLeft -= 1
    port.tools.later(LinkDesk.againMs) { [weak self] in
      if self?.state == nil { self?.open() }
    }
  }

  /** The iPhone's last context first, and only then may anything be drawn. What the system may never
      have been given goes out again: the same facts under the same ids, and what this watch holds. */
  private func opened() {
    catchUp()
    draw()
    if kept.isShown { port.hand(facts: kept.factTexts, mark: kept.mark) }
    renewContext()
  }

  /** Also puts right what a run that was cut short left undone: the face, and what was on its way. */
  private func catchUp() {
    isNear = port.wire.isNear
    take(context: port.wire.context)
    settle(kept.took(clockAt: port.tools.now(), in: port.tools.zone()))
    writeFace()
    port.wire.stopFacts(except: kept.factTexts)
    if owesContext { renewContext() }
  }

  private func take(context texts: [String]) {
    guard !texts.isEmpty else { return }
    settle(kept.took(context: texts, at: port.tools.now(), in: port.tools.zone()))
  }

  /** An Ask is answered with what came of it and the workout as it now is; anything else that waits for
      a reply gets an empty one. */
  private func said(_ texts: [String], _ reply: (([String]) -> Void)?) {
    let result = texts.reduce(nil as AnswerBody.Result?) { last, text in
      let took = kept.took(text, at: port.tools.now(), in: port.tools.zone())
      settle(took)
      return took.result ?? last
    }
    reply?(result.map { port.reply($0, with: ownState, mark: kept.mark) } ?? [])
  }

  /** The note goes first and a file can overtake it, so the last context is read again before the file
      is. What this watch holds is always said again after one, also when it was not wanted: the iPhone
      then knows it did not stay. */
  private func file(_ text: String) {
    take(context: port.wire.context)
    let took = kept.took(text, at: port.tools.now(), in: port.tools.zone())
    settle(took)
    if kept.mark != nil && !took.work.contains(.renewContext) { renewContext() }
  }

  private var ownState: StateBody? {
    for body in kept.given {
      if case .state(let mine) = body { return mine }
    }
    return nil
  }

  /** The one place anything kept on this watch changes. The order is the point: written, face, screens,
      then what is on its way and is no longer kept is stopped, then what is to be sent. */
  private func settle(_ took: LinkTook<State>) {
    let before = kept
    kept = took.state
    if kept != before {
      write()
      writeFace()
      if state != nil { draw() }
      port.wire.stopFacts(except: kept.factTexts)
    }
    took.drops.forEach { port.tools.log($0.kind) }
    took.work.forEach { perform($0) }
    // whoever keeps the state may say so too: a clear and a new person never depend on it
    let isOther = kept.mark != before.mark || kept.isShown != before.isShown
    if isOther && !took.work.contains(.renewContext) { renewContext() }
  }

  private func draw() {
    state = kept
    changed()
  }

  /** What cannot be written is taken away: what was there before may be what a clear was for. */
  private func write() {
    let text = kept.mark == nil ? nil : try? kept.text()
    if !store.write(text) { _ = store.write(nil) }
  }

  private func writeFace() {
    let text = kept.faceText
    guard face.read() != text else { return }
    if !face.write(text) { _ = face.write(nil) }
  }

  private func perform(_ work: LinkWork) {
    switch work {
    case .endWorkout: endWorkout()
    case .sayItGaveWay: gaveWay = true
    case .sendState: if let ownState { port.say(state: ownState, mark: kept.mark) }
    case .renewContext: renewContext()
    case .sendFacts(let texts): port.hand(facts: texts, mark: kept.mark)
    }
  }

  /** With nobody here it is empty, so the system keeps nothing of whoever was. */
  private func renewContext() {
    owesContext = !port.put(kept.given, mark: kept.mark)
  }
}
