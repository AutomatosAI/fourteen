// The workout's player on the watch: the same answers as the phone's (src/workouts/player.ts, the
// truth), for every state and action in src/watch/cases/player.json. What is kept is moments, never
// ticks, so both devices work out one count from one state. A move in reps waits for Done; a rest and a
// timed move run by themselves, and when one ends the next begins at the moment it ended. Pause holds
// the clock. Done and Skip carry the step they were drawn for, so a second press changes nothing.
//
// Pure: every moment is handed in, and each answer is a new player. A change here without one there
// fails the tests, and so does the other way about.

import Foundation

enum PlayerAction: Equatable {
  case done(step: Int)
  case skip(step: Int)
  case pause
  case resume
  /** The clock read again: the one action no person makes, and never sent. */
  case tick
  case finish
}

extension Player {
  /** Left alone this long, a running workout is put away. */
  static let awayMostMs: Moment = 3 * 60 * 60 * 1_000

  static func starting(_ made: WorkoutBody, at now: Moment) -> Player {
    Player(
      itemId: made.itemId, type: made.type, workout: made.workout, startedAt: now, touchedAt: now,
      index: 0, clock: clock(for: made.workout.steps.first, at: now), pausedAt: nil, pausedMs: 0,
      finishedAt: nil, skipped: [], programme: made.programme)
  }

  func after(_ action: PlayerAction, at now: Moment) -> Player {
    guard finishedAt == nil else { return self }
    let steps = workout.steps
    switch action {
    case .tick: return settled(steps, to: now)
    case .pause: return paused(steps, at: now)
    case .resume: return resumed(at: now).touched(at: now)
    case .done(let step): return leaving(step, steps, at: now, isSkip: false)
    case .skip(let step): return leaving(step, steps, at: now, isSkip: true)
    case .finish: return finished(steps, at: now)
    }
  }

  /** The step now; nil once finished. */
  func step(in steps: [PlayerStep]) -> PlayerStep? {
    finishedAt == nil && steps.indices.contains(index) ? steps[index] : nil
  }

  /** When the running clock of the step now ends, were it not paused; nil when none runs. */
  func clockEnds(in steps: [PlayerStep]) -> Moment? {
    guard let clock, let seconds = step(in: steps)?.clockSeconds else { return nil }
    return clock + Moment(seconds) * 1_000
  }

  /** Whole seconds left, rounded up; nil for a move in reps and once finished. */
  func secondsLeft(at now: Moment) -> Int? {
    guard let end = clockEnds(in: workout.steps) else { return nil }
    let left = max(0, end - (pausedAt ?? now))
    return Int(clamping: (left + 999) / 1_000)
  }

  /** How much of the running clock is left, 1 to 0, for the arc; nil as `secondsLeft` is. */
  func shareLeft(at now: Moment) -> Double? {
    guard let clock, let end = clockEnds(in: workout.steps) else { return nil }
    let whole = end - clock
    guard whole > 0 else { return 0 }
    return min(max(Double(end - (pausedAt ?? now)) / Double(whole), 0), 1)
  }

  /** How long it took, pauses left out. */
  var takenMs: Moment { max(0, (finishedAt ?? touchedAt) - startedAt - pausedMs) }

  /** The same in whole minutes, rounded down, and at least one. */
  var minutesTaken: Int { max(1, Int(clamping: takenMs / 60_000)) }

  /** No longer kept: running and left alone too long, paused on another day, or finished before
      yesterday. */
  func isStale(at now: Moment, in zone: TimeZone) -> Bool {
    let today = LocalDay.number(of: now, in: zone)
    if finishedAt != nil { return LocalDay.number(of: startedAt, in: zone) + 1 < today }
    if let pausedAt { return LocalDay.number(of: pausedAt, in: zone) != today }
    return now - max(touchedAt, clock ?? 0) > Player.awayMostMs
  }

  /** When it will have been left too long, if nobody touches it before; nil once it is over. */
  func leftTooLong(in zone: TimeZone) -> Moment? {
    if finishedAt != nil { return nil }
    if let pausedAt { return LocalDay.next(after: pausedAt, in: zone) }
    return max(touchedAt, clock ?? 0) + Player.awayMostMs + 1
  }
}

extension Player {
  private static func clock(for step: PlayerStep?, at now: Moment) -> Moment? {
    step?.clockSeconds == nil ? nil : now
  }

  /** The next step begins at `now`; past the last, the workout ends then. */
  private func advanced(_ steps: [PlayerStep], at now: Moment) -> Player {
    var next = self
    next.index = index + 1
    let isOver = next.index >= steps.count
    next.clock = isOver ? nil : Player.clock(for: steps[next.index], at: now)
    next.finishedAt = isOver ? now : nil
    return next
  }

  /** Every clock that has run out by `now` ends, and the next begins where it ended. */
  private func settled(_ steps: [PlayerStep], to now: Moment) -> Player {
    guard pausedAt == nil else { return self }
    var live = self
    while let end = live.clockEnds(in: steps), end <= now {
      live = live.advanced(steps, at: end)
    }
    return live
  }

  private func resumed(at now: Moment) -> Player {
    guard let pausedAt else { return self }
    let held = max(0, now - pausedAt)
    var next = self
    next.clock = clock.map { $0 + held }
    next.pausedAt = nil
    next.pausedMs = pausedMs + held
    return next
  }

  private func touched(at now: Moment) -> Player {
    var next = self
    next.touchedAt = max(touchedAt, now)
    return next
  }

  private func paused(_ steps: [PlayerStep], at now: Moment) -> Player {
    guard pausedAt == nil else { return self }
    var next = settled(steps, to: now)
    next.pausedAt = now
    return next.touched(at: now)
  }

  /** Done or Skip: nothing when the player has left the step it was drawn for. */
  private func leaving(
    _ step: Int, _ steps: [PlayerStep], at now: Moment, isSkip: Bool
  ) -> Player {
    let live = resumed(at: now).settled(steps, to: now)
    guard live.finishedAt == nil else { return live }
    guard live.index == step else { return self }
    var left = live
    if isSkip && live.step(in: steps)?.ofMove != nil { left.skipped = live.skipped + [live.index] }
    return left.advanced(steps, at: now).touched(at: now)
  }

  private func finished(_ steps: [PlayerStep], at now: Moment) -> Player {
    var live = resumed(at: now).settled(steps, to: now)
    guard live.finishedAt == nil else { return live }
    live.clock = nil
    live.finishedAt = now
    return live.touched(at: now)
  }
}
