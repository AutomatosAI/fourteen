// A wire that goes nowhere: what is put, said, asked and handed is kept to be looked at, and what the
// iPhone would say is said by hand. For the tests and for a screen's previews.

import Foundation

#if canImport(FourteenCore)
  @testable import FourteenCore
#endif

@MainActor
final class FakeWire: LinkWire {
  var isNear = true
  var context: [String] = []
  var isMoreComing = false
  /** False makes the system refuse every context. */
  var takesContext = true
  private(set) var factsGoing: [String] = []

  private(set) var opens = 0
  private(set) var contexts: [[String]] = []
  private(set) var said: [String] = []
  private(set) var asked: [String] = []
  private(set) var handed: [String] = []
  /** The answers waited for, in the order they were asked. */
  private(set) var waiting: [@MainActor ([String]?) -> Void] = []
  private var hear: (@MainActor (WireHeard) -> Void)?

  func open(_ hear: @escaping @MainActor (WireHeard) -> Void) {
    self.hear = hear
    opens += 1
  }

  func put(context texts: [String]) -> Bool {
    if takesContext { contexts += [texts] }
    return takesContext
  }

  func say(_ text: String) { said += [text] }

  func ask(_ text: String, then: @escaping @MainActor ([String]?) -> Void) {
    asked += [text]
    waiting += [then]
  }

  func hand(fact text: String) {
    handed += [text]
    factsGoing += [text]
  }

  func stopFacts(except kept: [String]) { factsGoing = factsGoing.filter(kept.contains) }

  /** The iPhone says something. A context is also the last one from then on. */
  func hears(_ heard: WireHeard) {
    if case .context(let texts) = heard { context = texts }
    hear?(heard)
  }

  /** The system has delivered what it had. */
  func delivers() { factsGoing = [] }
}
