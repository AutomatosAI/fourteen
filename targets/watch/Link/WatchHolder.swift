// The one object the watch app has (PRD-009 part F): the link with everything that is kept, and the
// workout's session, haptics and timer, each told of the same workout under way. The screens read what
// they draw here and say what was tapped, and nothing else on the watch changes anything.
//
// The workout is followed as it now is, whatever changed it: a tap, the iPhone, the clock or a clear.
// Nothing of it starts before the iPhone's last context has been read, because a sign-out may be waiting
// in that: a workout it clears must not have its session opened again first.

import Foundation
import Observation

#if canImport(FourteenCore)
  @testable import FourteenCore
#endif

@MainActor
@Observable
final class WatchHolder {
  @ObservationIgnored let link: WatchLink
  @ObservationIgnored private let workout: WorkoutRunner
  @ObservationIgnored private var isWaking = false
  @ObservationIgnored private var isAwake = false

  init(link: WatchLink, workout: WorkoutRunner) {
    self.link = link
    self.workout = workout
  }

  /** Once, at the app's start, whatever started it. */
  func start() {
    link.changed = { [weak self] in self?.follow() }
    // the workout that is there now, and never none: another may be in its place already
    link.endWorkout = { [weak self] in self?.follow() }
    link.start()
  }

  func front() {
    link.front()
    workout.session.front()
  }

  /** The iPhone started a workout (startWatchApp): only its kind comes this way, and the workout itself
      over the link, before or after. */
  func phoneAsked(_ activity: WorkoutActivity) { workout.session.phoneAsked(activity) }

  private var underway: Underway? { link.state?.underway }

  private func follow() {
    guard isAwake else { return wake() }
    workout.follow(underway)
  }

  private func wake() {
    guard !isWaking, link.state != nil else { return }
    isWaking = true
    Task { [self] in
      isAwake = true
      await workout.wake(
        with: underway, onStepOver: { [weak self] in self?.stepOver() },
        onClosed: { [weak self] in self?.closed($0, saved: $1) })
    }
  }

  /** Followed again though the clock changed nothing: the timer that ran out is the only one there is. */
  private func stepOver() {
    link.tick()
    follow()
  }

  /** Apple Health has the finished workout or never will. By now another may be under way: the finish of
      the one before it was told as that one took its place. */
  private func closed(_ run: String, saved: Bool) {
    guard underway?.run == run else { return }
    _ = link.tellFinish(saved: saved)
  }
}

/** What the screens draw. */
extension WatchHolder {
  var now: Moment { link.now }

  /** The whole of the app at one moment: nothing of anybody's until the link has read what waits. */
  func showing(at now: Moment) -> Showing {
    link.state?.showing(at: now, in: link.zone, isInReach: link.isNear) ?? .openIPhone
  }

  /** The look picked on the iPhone; one this watch does not know is drawn as the default. */
  var look: String { link.state?.note?.look ?? "" }

  /** The moment a drawing is of. The system may draw ahead of time, so the later of the two. */
  func moment(of date: Date) -> Moment { max(Moment(date: date), now) }

  /** The workout that has just ended, until it is no news. */
  func finishing(at now: Moment) -> Finishing? { link.state?.finishing(at: now, in: link.zone) }

  /** Whether Apple Health has the workout that ended: as it was kept, which an app started again still has,
      or as the session finds. nil while it is not known. */
  func isSaved(_ run: String) -> Bool? {
    if let over = underway, over.run == run, let saved = over.isSaved { return saved }
    return session.isSaved(run)
  }

  /** What may come up by itself. */
  func toSay(at now: Moment) -> ToSay {
    let going = link.state?.going(at: now, in: link.zone)
    return ToSay(
      gaveWay: gaveWay, ended: finishing(at: now), run: going?.run, isAskDue: session.isAskDue,
      trouble: session.trouble)
  }

  /** The heart rate, whether the finish is being saved, what is wrong and whether to ask: the session
      says each, and the heart rate is read as it is drawn and never handed on. */
  var session: SessionKeeper { workout.session }

  /** Something asked of the iPhone has been waiting for five seconds. */
  var isStillTrying: Bool { link.isStillTrying }

  /** The iPhone's workout took the place of this watch's: said once. */
  var gaveWay: Bool { link.gaveWay }
  func seenItGaveWay() { link.seenItGaveWay() }
}

/** What a person does. */
extension WatchHolder {
  /** What Start asks first, in order, each waited for. */
  var startAsks: [StartAsk] {
    StartAsk.all(
      going: link.state?.going(at: link.now, in: link.zone), leave: workout.session.state.leave)
  }

  /** Starts a workout of the library, by the id its row has. False when this watch does not have it. */
  func start(_ id: String) -> Bool { link.startWorkout(id) }

  /** Done, Skip, Pause, Resume or Finish. What to say when it was asked of the iPhone and not done. */
  func tap(_ action: PlayerAction) async -> Said? {
    guard let asked = await link.tap(action) else { return nil }
    feel(asked, answered: WristHaptic.acted)
    return LinkWords.act(asked)
  }

  /** The iPhone has the workout and is out of reach: pressing anything in it carries it on here first. A
      key that would only be refused is no key. */
  func press(_ action: PlayerAction) async -> Said? {
    _ = link.carryOnHere()
    return await tap(action)
  }

  func carryOnHere() -> Bool { link.carryOnHere() }

  /** Yes or No to "Dry today?", kept until the iPhone has it. */
  func answerDry(_ answer: DryBody.Answer) -> Bool { link.answerDry(answer) }

  /** The pint button, asked now or refused now. What to say of it. */
  func pint() async -> Said {
    let asked = await link.pint()
    feel(asked, answered: WristHaptic.sent)
    return LinkWords.pint(asked)
  }

  /** Felt once for each press: one that was already waiting for its answer is felt with that. */
  private func feel(_ asked: LinkAsked, answered: (AnswerBody.Result) -> WristHaptic?) {
    switch asked {
    case .answered(let result): if let haptic = answered(result) { workout.play(haptic) }
    case .away, .silent: workout.play(.failure)
    case .alreadyAsked: break
    }
  }
}
