// The watch's workout session, kept as the player has the workout (PRD-009 US-908). Told of each change
// of the workout under way, it takes the steps SessionPlan names, one at a time, and says when a
// finished one is in Apple Health or never will be. A workout never waits for it: refused, failed or
// ended by another app, the session is only gone, and the workout goes on.
//
// The heart rate is here, in memory, while the session records, and nowhere else.

import Foundation
import Observation

/** What the screen has to say of the session while a workout goes on without one. */
enum SessionTrouble: Equatable {
  /** Another app's workout took its place. It is never taken back without a yes. */
  case anotherApp
  case failed
}

/** The run whose session another app took, kept so that opening the app again does not take it back. */
@MainActor
protocol LostRunKeeping: AnyObject {
  var run: String? { get set }
}

@MainActor
@Observable
final class SessionKeeper {
  /** How long a session the iPhone asked for waits for its workout to come over the link. */
  static let workoutWaitMs: Moment = 60_000

  private(set) var state = SessionState()
  private(set) var trouble: SessionTrouble?
  /** The last finished workout Apple Health took. */
  private(set) var savedRun: String?
  private var reading: HeartReading?

  private let door: HealthDoor
  private let clock: WatchClock
  private let lost: LostRunKeeping
  /** A finished workout was saved, or will not be: the link tells the iPhone (Wrist.tellingFinish). */
  @ObservationIgnored var onClosed: (@MainActor (_ run: String, _ saved: Bool) -> Void)?
  @ObservationIgnored private var isAwake = false
  @ObservationIgnored private var work: Task<Void, Never>?
  @ObservationIgnored private var waiting: Task<Void, Never>?
  @ObservationIgnored private var fading: Task<Void, Never>?
  /** Why the session that is open was lost, when it was. */
  @ObservationIgnored private var loss: SessionLoss?

  init(door: HealthDoor, clock: WatchClock, lost: LostRunKeeping) {
    self.door = door
    self.clock = clock
    self.lost = lost
    door.heard = { [weak self] in self?.hear($0) }
  }

  /** The heart rate to show now; nil when there is none, or the last is too old to be true. */
  func heart(at now: Moment) -> Int? {
    reading.flatMap { $0.isFresh(at: now) ? $0.beats : nil }
  }

  /** The app's own words are due: a workout is going that Apple Health has not been asked about, as when
      the first one was started on the iPhone. */
  var isAskDue: Bool {
    state.leave == .notAsked && state.wanted.map { $0.player.finishedAt == nil } == true
  }

  /** Apple Health is saving the workout that has just ended. */
  var isSaving: Bool {
    state.open?.recording == .on && state.wanted?.player.finishedAt != nil
  }

  /** What came of a finished workout: nil while that is not known yet. */
  func isSaved(_ run: String) -> Bool? {
    if savedRun == run { return true }
    return state.closed == run ? false : nil
  }

  /** At each start of the app, before anything else: the workout as it was kept, and the session if the
      system kept that too. */
  func wake(with underway: Underway?) async {
    guard !isAwake else { return follow(underway) }
    state.wanted = underway
    state.leave = door.leave
    bar(for: underway?.run)
    if let found = await door.recover() { state.open = session(found) }
    isAwake = true
    go()
  }

  /** The workout under way, each time it changes, wherever the change came from. */
  func follow(_ underway: Underway?) {
    state.wanted = underway
    if underway?.player.finishedAt == nil, underway != nil { state.asked = nil }
    if isAwake && state.barred != underway?.run { bar(for: underway?.run) }
    go()
  }

  /** The iPhone started a workout and woke this app for it (startWatchApp). The system wants a session
      now; the workout comes over the link, before or after. */
  func phoneAsked(_ activity: WorkoutActivity) {
    if let wanted = state.wanted, wanted.player.finishedAt == nil { return }
    state.asked = activity
    go()
  }

  /** "Continue", after the app's own words. */
  func ask() async -> HealthLeave {
    state.leave = await door.ask()
    go()
    return state.leave
  }

  /** The app is in front again: what is allowed may have changed, and what could not be opened behind
      may be now. A session another app took stays taken. */
  func front() {
    guard isAwake else { return }
    state.leave = door.leave
    if trouble == .failed, state.open == nil, state.leave != .refused {
      state.barred = nil
      trouble = nil
    }
    go()
  }

  /** Once every step there is has been taken: for the tests. */
  func settled() async {
    while let work { await work.value }
  }
}

extension SessionKeeper {
  private func go() {
    guard isAwake, work == nil else { return }
    work = Task {
      while let step = self.state.next { await self.take(step) }
      self.work = nil
    }
  }

  private func take(_ step: SessionStep) async {
    switch step {
    case .open(let activity, let run): await open(activity, run)
    case .claim(let run):
      waiting?.cancel()
      state.open?.run = run
      if let loss { note(loss, of: run) }
    case .record(let start):
      let began = await door.record(from: start)
      state.open?.recording = began ? .on : .refused
    case .pause:
      door.pause()
      state.open?.isPaused = true
    case .resume:
      door.resume()
      state.open?.isPaused = false
    case .save(let record): over(saved: await door.save(record))
    case .drop:
      door.drop()
      over(saved: false)
    case .close(let run): close(run, saved: false)
    }
  }

  private func open(_ activity: WorkoutActivity, _ run: String?) async {
    state.asked = nil
    loss = nil
    state.open = OpenSession(run: run)
    if await door.open(activity) {
      if run == nil { waitForWorkout() }
      return
    }
    state.open = nil
    // one another app took meanwhile was said to be, and stays that
    guard let run, state.barred != run else { return }
    state.barred = run
    trouble = .failed
  }

  /** The session is over, whichever way. */
  private func over(saved: Bool) {
    let run = state.open?.run
    state.open = nil
    reading = nil
    guard let run, run == state.wanted?.run, state.wanted?.player.finishedAt != nil else { return }
    close(run, saved: saved)
  }

  private func close(_ run: String, saved: Bool) {
    state.closed = run
    if saved { savedRun = run }
    onClosed?(run, saved)
  }

  /** What the system kept, for the workout it was recording; for any other it is dropped, by the plan. */
  private func session(_ found: RecoveredSession) -> OpenSession {
    OpenSession(
      run: isOfWanted(found) ? state.wanted?.run : "",
      recording: found.recordingFrom == nil ? .notYet : .on, isPaused: found.isPaused)
  }

  private func isOfWanted(_ found: RecoveredSession) -> Bool {
    guard let from = found.recordingFrom, let start = state.wanted?.player.startedAt else {
      return false
    }
    return abs(from - start) < 1_000
  }

  /** A session with no workout keeps the watch awake for nothing: it is not kept for ever. */
  private func waitForWorkout() {
    waiting?.cancel()
    waiting = Task {
      let end = self.clock.now() + SessionKeeper.workoutWaitMs
      guard (try? await self.clock.wait(until: end)) != nil, !Task.isCancelled else { return }
      self.state.open?.isGivenUp = true
      self.go()
    }
  }

  private func hear(_ event: HealthEvent) {
    guard let open = state.open else { return }
    switch event {
    case .heart(let read):
      reading = open.isLive && open.recording == .on ? read : nil
      fade()
    case .lost(let why):
      reading = nil
      state.open?.isLive = false
      loss = why
      if let run = open.run { note(why, of: run) }
    }
  }

  /** Too old to be true, the last one goes, and with that the screen is drawn again: when the watch is off
      the wrist no other comes to do it. */
  private func fade() {
    fading?.cancel()
    guard let last = reading else { return }
    fading = Task {
      let end = last.at + HeartReading.freshMs
      guard (try? await self.clock.wait(until: end)) != nil, !Task.isCancelled else { return }
      self.reading = nil
    }
  }

  private func note(_ loss: SessionLoss, of run: String) {
    state.barred = run
    trouble = loss == .anotherApp ? .anotherApp : .failed
    if loss == .anotherApp { lost.run = run }
  }

  /** Whether another app took this workout's session, in this launch or before it. A run that is over or
      gone is forgotten. */
  private func bar(for run: String?) {
    let isTaken = run != nil && lost.run == run
    if !isTaken && lost.run != nil { lost.run = nil }
    state.barred = isTaken ? run : nil
    trouble = isTaken ? .anotherApp : nil
  }
}
