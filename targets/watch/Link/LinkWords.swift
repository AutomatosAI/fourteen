// What the watch says about the link (PRD-009 US-909; docs/watch-link.md says when each is true). A
// press that may have been done is never said not to have been.

import Foundation

#if canImport(FourteenCore)
  @testable import FourteenCore
#endif

enum LinkWords {
  static let openIPhone = "Open Fourteen on your iPhone."
  static let stillTrying = "Still trying."
  static let carryOn = "Carry on here"
  static let gaveWay = "You started a later workout on your iPhone. That one carries on."

  /** After the pint button. */
  static func pint(_ asked: LinkAsked) -> String {
    switch asked {
    case .answered(.done): return "Sent to your group."
    case .away: return "Your iPhone isn’t near. Nothing was sent."
    case .silent: return "No answer yet. Look on your iPhone to see if it was sent."
    case .alreadyAsked: return stillTrying
    case .answered(.signedOut): return "Nothing was sent. \(openIPhone)"
    case .answered(.noSignal): return "Your iPhone has no signal. Nothing was sent."
    case .answered(.busy): return "Auto is still answering. Nothing was sent. Try in a moment."
    case .answered(.late): return "That took too long. Nothing was sent."
    case .answered(.unread): return "Nothing was sent. Update Fourteen on your watch and iPhone."
    case .answered(.refused), .answered(.notHere): return "Nothing was sent."
    }
  }

  /** After Done, Skip, Pause, Resume or Finish in a workout the iPhone has; nil when it was done, which
      the screen shows by itself. */
  static func act(_ asked: LinkAsked) -> String? {
    switch asked {
    case .answered(.done): return nil
    case .away: return "Your iPhone isn’t near. Nothing was changed."
    case .silent: return "No answer yet. Look on your iPhone."
    case .alreadyAsked: return stillTrying
    case .answered(.notHere): return "Your iPhone no longer has this workout."
    case .answered(.signedOut): return "Nothing was changed. \(openIPhone)"
    case .answered(.late): return "That took too long. Nothing was changed."
    case .answered(.unread): return "Nothing was changed. Update Fourteen on your watch and iPhone."
    case .answered(.noSignal), .answered(.busy), .answered(.refused): return "Nothing was changed."
    }
  }
}
