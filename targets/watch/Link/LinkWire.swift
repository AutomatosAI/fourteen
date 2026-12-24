// The way out of the watch and in again, as the rest of the app sees it (docs/watch-link.md): what
// there is to do and what there is to hear. WatchSession.swift is the real one, over Apple's session, and
// FakeWire.swift the one for tests and previews. A wire carries texts and reads none of them: what they
// mean is Core's (LinkMessage.read), and what is done about it LinkDesk's.

import Foundation

/** What comes from the iPhone, always on the main actor and in the order it came. */
enum WireHeard {
  /** The session is open: the iPhone's last context can be read from now on. */
  case opened
  /** It would not open. What waits in the context is not known, so nothing may be drawn. */
  case notOpened
  case context([String])
  /** A message by itself. `reply` is there when the iPhone waits for an answer, and is called once. */
  case said([String], reply: (([String]) -> Void)?)
  /** A file, read whole: the file itself is gone by now. Empty when it could not be read. */
  case file(String)
  /** The iPhone came near, or went. */
  case near
}

@MainActor
protocol LinkWire: AnyObject {
  /** The iPhone can answer now. */
  var isNear: Bool { get }
  /** The last context the iPhone left, also the one that came with the app closed. */
  var context: [String] { get }
  /** More is waiting to be handed over by the system. */
  var isMoreComing: Bool { get }
  /** The facts the system has and has not delivered. */
  var factsGoing: [String] { get }

  /** Opens the session; again, when it would not open. */
  func open(_ hear: @escaping @MainActor (WireHeard) -> Void)
  /** This watch's whole context, in place of its last. False when it was not taken. */
  func put(context texts: [String]) -> Bool
  /** A message nobody answers, and nobody keeps: gone when the iPhone is away. */
  func say(_ text: String)
  /** A message that wants an answer: what came back, or nil when it failed. */
  func ask(_ text: String, then: @escaping @MainActor ([String]?) -> Void)
  /** One fact into the system's own queue. */
  func hand(fact text: String)
  /** Takes every fact but these out of that queue. */
  func stopFacts(except kept: [String])
}
