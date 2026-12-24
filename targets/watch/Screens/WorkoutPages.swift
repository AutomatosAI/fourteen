// A workout that is going (PRD-009 US-908): the move in the middle, Pause, Skip and Finish above it, and
// below it the others in the room, or what is next. While the iPhone has the workout and is away, its
// keys carry it on here.

import SwiftUI

enum WorkoutPage: String {
  case controls, step, beside
}

struct WorkoutPages: View {
  let screen: WorkoutScreen
  @Environment(Front.self) private var front

  var body: some View {
    TabView(selection: Bindable(front).step) {
      ControlsPage(screen: screen).tag(WorkoutPage.controls)
      StepPage(screen: screen).tag(WorkoutPage.step)
      BesidePage(screen: screen).tag(WorkoutPage.beside)
    }
    .tabViewStyle(.verticalPage)
    .ignoresSafeArea()
    // the step now is what a person looks for, whichever page they were on
    .onChange(of: screen.player.index) { front.step = .step }
    .onChange(of: screen.underway.run) { front.step = .step }
    .onDisappear { front.step = .step }
  }
}

/** The step now. It is drawn once a second while its clock runs, on the clock's own seconds. One that waits
    for the person is drawn when something changes and at no other time: on a timeline of its own, inside
    the app's, the app stopped answering for minutes. */
struct StepPage: View {
  let screen: WorkoutScreen
  @Environment(WatchHolder.self) private var watch

  var body: some View {
    if screen.isCounting, let clock = screen.player.clock {
      TimelineView(.periodic(from: clock.date, by: 1)) { step(at: watch.moment(of: $0.date)) }
    } else {
      step(at: watch.now)
    }
  }

  private func step(at now: Moment) -> StepScreen {
    StepScreen(screen: live(at: now), now: now)
  }

  /** A clock that has run out has moved the workout on, a moment before anything else says so. */
  private func live(at now: Moment) -> WorkoutScreen {
    if case .workout(let live) = watch.showing(at: now) { return live }
    return screen
  }
}

private struct StepScreen: View {
  let screen: WorkoutScreen
  let now: Moment
  @Environment(WatchHolder.self) private var watch
  @Environment(Front.self) private var front

  var body: some View {
    let says = StepSays(screen, at: now)
    ActivityScreen(
      shown: ActivityScreen.Shown(
        kind: kind, name: says.title, label: says.isWrittenByAI ? Words.writtenByAI : nil,
        note: note, count: says.count, share: screen.player.shareLeft(at: now), isHeld: isPaused,
        pulse: watch.session.heart(at: now), after: says.after, key: key, spoken: says.spoken))
  }

  private var isPaused: Bool { screen.player.pausedAt != nil }

  private var kind: ActivityPlan.Kind {
    guard let move = screen.step.ofMove?.move else { return .rest }
    return move.seconds == nil ? .reps : .timed
  }

  private var note: String? {
    if screen.canCarryOn { return Words.phoneAway }
    if watch.isStillTrying { return Words.stillTrying }
    return isPaused ? Words.paused : nil
  }

  private var key: Key? {
    if isPaused { return pressing(Words.carryOn, .resume) }
    if kind == .reps { return pressing(Words.done, .done(step: screen.player.index)) }
    guard screen.canCarryOn else { return nil }
    return Key(words: Words.carryOnHere) { _ = watch.carryOnHere() }
  }

  private func pressing(_ words: String, _ action: PlayerAction) -> Key {
    Key(words: words) { front.press(action, on: watch) }
  }
}
