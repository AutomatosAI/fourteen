// The one file that holds Apple's WatchConnectivity (PRD-009 US-909). It opens the session, turns what
// arrives into texts on the main actor, in order, and sends the texts it is given. It decides nothing.
//
// A file is read here and at once: the system deletes it when the call returns. A clock of its own would
// be a second truth, so there is none: how long an answer is waited for is LinkPort's.

import Foundation
import WatchConnectivity

@MainActor
final class WatchSession: NSObject, LinkWire {
  private let session = WCSession.default
  private var hear: (@MainActor (WireHeard) -> Void)?

  func open(_ hear: @escaping @MainActor (WireHeard) -> Void) {
    self.hear = hear
    session.delegate = self
    session.activate()
  }

  private var isOpen: Bool { session.activationState == .activated }

  var isNear: Bool { isOpen && session.isReachable }
  var context: [String] { Link.unpack(session.receivedApplicationContext) }
  var isMoreComing: Bool { session.hasContentPending }
  var factsGoing: [String] {
    session.outstandingUserInfoTransfers.flatMap { Link.unpack($0.userInfo) }
  }

  func put(context texts: [String]) -> Bool {
    guard isOpen else { return false }
    do {
      try session.updateApplicationContext(Link.pack(texts))
      return true
    } catch {
      return false
    }
  }

  func say(_ text: String) {
    guard isNear else { return }
    session.sendMessage(Link.pack([text]), replyHandler: nil, errorHandler: nil)
  }

  func ask(_ text: String, then: @escaping @MainActor ([String]?) -> Void) {
    guard isNear else { return then(nil) }
    session.sendMessage(
      Link.pack([text]),
      replyHandler: { reply in
        let texts = Link.unpack(reply)
        onMain { then(texts) }
      },
      errorHandler: { _ in onMain { then(nil) } })
  }

  func hand(fact text: String) {
    guard isOpen else { return }
    session.transferUserInfo(Link.pack([text]))
  }

  func stopFacts(except kept: [String]) {
    session.outstandingUserInfoTransfers
      .filter { !Link.unpack($0.userInfo).contains(where: kept.contains) }
      .forEach { $0.cancel() }
  }

  /** From the session's own queue to the main actor. The queue is first in, first out, so a clear is
      never overtaken by what came after it. */
  private nonisolated func tell(_ heard: WireHeard) {
    onMain { self.hear?(heard) }
  }
}

private func onMain(_ work: @escaping @MainActor () -> Void) {
  DispatchQueue.main.async { MainActor.assumeIsolated { work() } }
}

extension WatchSession: WCSessionDelegate {
  nonisolated func session(
    _ session: WCSession, activationDidCompleteWith activationState: WCSessionActivationState,
    error: Error?
  ) {
    tell(activationState == .activated && error == nil ? .opened : .notOpened)
  }

  nonisolated func session(
    _ session: WCSession, didReceiveApplicationContext applicationContext: [String: Any]
  ) {
    tell(.context(Link.unpack(applicationContext)))
  }

  nonisolated func session(_ session: WCSession, didReceiveMessage message: [String: Any]) {
    tell(.said(Link.unpack(message), reply: nil))
  }

  nonisolated func session(
    _ session: WCSession, didReceiveMessage message: [String: Any],
    replyHandler: @escaping ([String: Any]) -> Void
  ) {
    tell(.said(Link.unpack(message), reply: { replyHandler(Link.pack($0)) }))
  }

  nonisolated func session(_ session: WCSession, didReceive file: WCSessionFile) {
    tell(.file(WatchSession.text(of: file.fileURL)))
    try? FileManager.default.removeItem(at: file.fileURL)
  }

  nonisolated func sessionReachabilityDidChange(_ session: WCSession) {
    tell(.near)
  }

  /** Empty for one that is not text, or is longer than any message could be: neither is read. */
  private nonisolated static func text(of url: URL) -> String {
    let bytesMost = Link.textMost * 3
    guard
      let size = try? url.resourceValues(forKeys: [.fileSizeKey]).fileSize, size <= bytesMost,
      let data = try? Data(contentsOf: url)
    else { return "" }
    return String(data: data, encoding: .utf8) ?? ""
  }
}
