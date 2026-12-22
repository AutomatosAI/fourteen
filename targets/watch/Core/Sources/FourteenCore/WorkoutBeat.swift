// What the wrist feels in a workout, and the one timer it needs (PRD-009 US-908; watch standard W5.1,
// W5.3, W9.6). Told of each change of the workout under way, it plays that change once, and waits for
// the next moment something happens by itself: one of the three light taps, or a step's end, when it has
// the clock read again. With the wrist down this goes on while the workout session is open.

import Foundation

@MainActor
final class WorkoutBeat {
  private let clock: WatchClock
  private let play: @MainActor (WristHaptic) -> Void
  /** A step's clock has run out: Wrist.ticked, and what comes of it back through `follow`. */
  var onStepOver: (@MainActor () -> Void)?
  private var felt: Underway?
  private var timer: Task<Void, Never>?

  init(clock: WatchClock, play: @escaping @MainActor (WristHaptic) -> Void) {
    self.clock = clock
    self.play = play
  }

  /** At the start of the app: a workout that was going already is not felt as one that begins. */
  func wake(with underway: Underway?) {
    felt = underway
    wait(for: underway)
  }

  func follow(_ underway: Underway?) {
    let change = WristHaptic.change(from: felt, to: underway)
    felt = underway
    if let change { play(change) }
    wait(for: underway)
  }

  private func wait(for underway: Underway?) {
    timer?.cancel()
    timer = nil
    guard let player = underway?.player, player.finishedAt == nil else { return }
    timer = Task { [weak self] in await self?.count(player) }
  }

  /** The light taps, and then the end of the step. */
  private func count(_ player: Player) async {
    var last = clock.now()
    while let next = player.nextMoment(after: last) {
      let isTap = player.clicks(after: last).first == next
      guard (try? await clock.wait(until: next)) != nil, !Task.isCancelled else { return }
      guard isTap else {
        onStepOver?()
        return
      }
      // one that comes late, after the next was due, is not made up for
      last = max(clock.now(), next)
      play(.click)
    }
  }
}
