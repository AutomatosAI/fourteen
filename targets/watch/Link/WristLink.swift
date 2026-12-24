// Core's Wrist as what the link keeps (LinkState.swift), and what a person does on this watch, done or
// asked through it (docs/watch-link.md). Core decides all of it: here it is only handed on.

import Foundation

#if canImport(FourteenCore)
  @testable import FourteenCore
#endif

typealias WatchLink = LinkDesk<Wrist>

extension Wrist: LinkState {
  var isShown: Bool { note != nil }
  var factTexts: [String] { facts.map(\.text) }

  /** Written the same way each time, so the face is drawn again only when it says something else. */
  var faceText: String? {
    guard let face else { return nil }
    let encoder = JSONEncoder()
    encoder.outputFormatting = [.sortedKeys]
    return (try? encoder.encode(face)).map { String(decoding: $0, as: UTF8.self) }
  }

  func took(context texts: [String], at now: Moment, in zone: TimeZone) -> LinkTook<Wrist> {
    hearing(context: texts, at: now, in: zone).link
  }

  func took(_ text: String, at now: Moment, in zone: TimeZone) -> LinkTook<Wrist> {
    hearing(text, at: now, in: zone).link
  }

  func took(reply texts: [String], at now: Moment, in zone: TimeZone) -> LinkTook<Wrist> {
    hearing(reply: texts, at: now, in: zone).link
  }

  func took(clockAt now: Moment, in zone: TimeZone) -> LinkTook<Wrist> {
    ticked(at: now, in: zone).link
  }
}

extension Heard {
  var link: LinkTook<Wrist> {
    LinkTook(state: wrist, work: tasks.map(\.link), result: answer, drops: drops)
  }
}

extension WristTask {
  var link: LinkWork {
    switch self {
    case .endWorkout: return .endWorkout
    case .sayItGaveWay: return .sayItGaveWay
    case .sendState: return .sendState
    case .renewContext: return .renewContext
    case .sendFacts(let texts): return .sendFacts(texts)
    }
  }
}

extension LinkDesk where State == Wrist {
  /** False when this watch does not have it whole. */
  func startWorkout(_ id: String) -> Bool {
    let run = newId()
    return change { wrist, now, zone in wrist.starting(id, run: run, at: now, in: zone)?.link }
  }

  /** nil when it was done here, or there was nothing to do; else what came of asking the iPhone. */
  func tap(_ action: PlayerAction) async -> LinkAsked? {
    var asked: ActBody?
    change { wrist, now, zone in
      switch wrist.tapped(action, at: now, in: zone) {
      case .applied(let heard): return heard.link
      case .ask(let act):
        asked = act
        return nil
      case .nothing: return nil
      }
    }
    guard let asked else { return nil }
    return await ask(.act(asked))
  }

  /** False while the iPhone is in reach, or when it has no workout going. */
  func carryOnHere() -> Bool {
    let isInReach = isNear
    return change { wrist, now, zone in
      guard wrist.canCarryOn(at: now, in: zone, isInReach: isInReach) else { return nil }
      return wrist.carryingOn(at: now, in: zone)?.link
    }
  }

  /** False when it is not being asked. */
  func answerDry(_ answer: DryBody.Answer) -> Bool {
    let id = newId()
    return change { wrist, now, zone in wrist.answeringDry(answer, id: id, at: now, in: zone)?.link }
  }

  /** False when there is nothing to say of it, or it was said before. */
  func tellFinish(saved: Bool) -> Bool {
    let id = newId()
    return change { wrist, now, zone in
      wrist.tellingFinish(saved: saved, id: id, at: now, in: zone)?.link
    }
  }

  func pint() async -> LinkAsked {
    guard let group = state?.note?.group.id else { return .answered(.signedOut) }
    return await ask(.pint(PintBody(group: group)))
  }
}
