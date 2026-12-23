// The workout under way as this watch has it, and whose it is (docs/watch-link.md, "Either way: the
// workout under way"). One device owns it: only that one applies what is tapped and raises `rev`. The
// other shows it. Carry on here raises `turn`. Whose words it is was said as it began, and nothing done
// here changes that. When two states meet, Claim.standing says which stands
// (MessagesRules.swift); two of the other device's own have not met, and the later is the one it has.
// Nothing merges, so a state that does not stand changes nothing at all.

import Foundation

struct Underway: Codable, Equatable {
  let state: StateBody
  /** This watch is the one that has it. */
  let isMine: Bool
  /** When the state was made, by the clock of the device that made it. */
  let at: Moment
  /** Its end is among the facts for the iPhone, so it is never put there twice. */
  let isTold: Bool
  /** Whether Apple Health took the finished workout; nil until that is known. Kept with it, so that an app
      started again says the same. */
  var isSaved: Bool?

  var player: Player { state.player }
  var run: String { state.run }

  static func starting(_ made: WorkoutBody, run: String, at now: Moment) -> Underway {
    let state = StateBody(
      run: run, turn: 1, rev: 0, writer: made.writer, player: .starting(made, at: now))
    return Underway(state: state, isMine: true, at: now, isTold: false)
  }

  static func following(_ state: StateBody, at: Moment) -> Underway {
    Underway(state: state, isMine: false, at: at, isTold: false)
  }

  /** What a person did, on the device that has it. The same workout when it changed nothing. */
  func after(_ action: PlayerAction, at now: Moment) -> Underway {
    let next = player.after(action, at: now)
    guard next != player else { return self }
    // a clock that ran out is no change to send: both devices work it out. A finish is.
    let isChange = isMine && (action != .tick || next.finishedAt != nil)
    let changed = StateBody(
      run: run, turn: state.turn, rev: state.rev + (isChange ? 1 : 0), writer: state.writer,
      player: next)
    return Underway(state: changed, isMine: isMine, at: isChange ? now : at, isTold: isTold)
  }

  /** Carry on here: this watch has it from now on, as it was. nil when it has it already, or it is over. */
  func carriedOn(at now: Moment) -> Underway? {
    guard !isMine, player.after(.tick, at: now).finishedAt == nil else { return nil }
    let ours = StateBody(
      run: run, turn: state.turn + 1, rev: 0, writer: state.writer, player: player)
    return Underway(state: ours, isMine: true, at: now, isTold: false)
  }

  /** This watch's own, finished on a day that is over, with nothing of it left to tell the iPhone. */
  func isDealtWith(at now: Moment, in zone: TimeZone) -> Bool {
    guard isMine, let finishedAt = player.finishedAt, isTold || player.end == .thrownAway else {
      return false
    }
    return LocalDay.number(of: finishedAt, in: zone) < LocalDay.number(of: now, in: zone)
  }

  /** Its finish, for the iPhone to be told: this watch's own, kept, and not told before. */
  func finish(saved: Bool) -> LinkBody? {
    guard isMine, !isTold, player.end?.isKept == true else { return nil }
    return .finished(FinishedBody(run: run, turn: state.turn, saved: saved, player: player))
  }

  /** Over, with what Apple Health made of it. Only a workout of this watch's own is told to the iPhone. */
  func told(saved: Bool) -> Underway {
    Underway(state: state, isMine: isMine, at: at, isTold: isMine, isSaved: saved)
  }
}

/** What comes of a state from the other device. */
enum Meeting: Equatable {
  /** It stands: this watch shows it. `gaveWay` when it took the place of another workout, which this watch had
      going until now. The same workout carried on on the iPhone took no other's. */
  case taken(Underway, gaveWay: Bool)
  /** This watch has the one that stands: it is sent back, once for each that came. */
  case sendBack
  case nothing

  static func between(_ held: Underway?, _ got: StateBody, at: Moment) -> Meeting {
    guard let held else { return .taken(.following(got, at: at), gaveWay: false) }
    let which = held.isMine ? Claim.standing : Claim.newest
    switch which(held.state.claim, got.claim) {
    case .got:
      let isGoing = held.isMine && held.player.finishedAt == nil
      return .taken(.following(got, at: at), gaveWay: isGoing && held.run != got.run)
    case .held: return held.isMine ? .sendBack : .nothing
    case .same: return .nothing
    }
  }
}

extension ActBody {
  var playerAction: PlayerAction {
    switch action {
    case .done: return .done(step: step ?? 0)
    case .skip: return .skip(step: step ?? 0)
    case .pause: return .pause
    case .resume: return .resume
    case .finish: return .finish
    }
  }

  /** What to ask of the device that has the workout; nil for a tick, which nobody sends. */
  static func asking(_ action: PlayerAction, of run: String) -> ActBody? {
    switch action {
    case .done(let step): return ActBody(run: run, action: .done, step: step)
    case .skip(let step): return ActBody(run: run, action: .skip, step: step)
    case .pause: return ActBody(run: run, action: .pause, step: nil)
    case .resume: return ActBody(run: run, action: .resume, step: nil)
    case .finish: return ActBody(run: run, action: .finish, step: nil)
    case .tick: return nil
    }
  }
}
