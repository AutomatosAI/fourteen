// What the watch says once something was asked of the iPhone (PRD-009 US-909; docs/watch-link.md says when
// each is true). The words are Words.swift's. A press that may have been done is never said not to have
// been.

import Foundation

#if canImport(FourteenCore)
  @testable import FourteenCore
#endif

enum LinkWords {
  /** After the pint button. */
  static func pint(_ asked: LinkAsked) -> Said {
    switch asked {
    case .answered(.done): return Words.pintSent
    case .away: return Words.pintAway
    case .silent: return Words.pintSilent
    case .alreadyAsked: return Said(.loud(Words.stillTrying))
    case .answered(.signedOut): return Words.pintSignedOut
    case .answered(.noSignal): return Words.pintNoSignal
    case .answered(.busy): return Words.pintBusy
    case .answered(.late): return Words.pintLate
    case .answered(.unread): return Words.pintUnread
    case .answered(.refused), .answered(.notHere): return Words.pintRefused
    }
  }

  /** After Done, Skip, Pause, Resume or Finish in a workout the iPhone has; nil when it was done, which
      the screen shows by itself. */
  static func act(_ asked: LinkAsked) -> Said? {
    switch asked {
    case .answered(.done): return nil
    case .away: return Words.askedAway
    case .silent: return Words.askedSilent
    case .alreadyAsked: return Said(.loud(Words.stillTrying))
    case .answered(.notHere): return Words.askedNotHere
    case .answered(.signedOut): return Words.askedSignedOut
    case .answered(.late): return Words.askedLate
    case .answered(.unread): return Words.askedUnread
    case .answered(.noSignal), .answered(.busy), .answered(.refused): return Words.askedRefused
    }
  }
}
