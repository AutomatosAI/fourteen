// Apple Health and the watch's one workout session (PRD-009 US-908), and the only file of the watch that
// uses HealthKit. The order is Apple's own: "Running workout sessions" (open, start, collect; stop, wait
// until it has stopped, end the collection, finish, end) and `recoverActiveWorkoutSession` for a session
// the system kept through the end of the app. HKWorkoutSession, HKLiveWorkoutBuilder.
//
// - It asks to save workouts and to read the heart rate, and for nothing else.
// - The heart rate is read here from the live builder and handed over once, for the screen. The samples
//   themselves are the watch's own, which it puts in Apple Health in any workout.
// - What it writes: the workout, from its start to its end, with the minutes and the type the player
//   says (WorkoutMark). What the system adds to a workout of its own, the energy among it, is left as
//   the system has it, and never read.
// - Nothing is logged: a failure is an answer, and never says why it failed for whom.

import HealthKit

@MainActor
final class HealthKitDoor: NSObject, HealthDoor {
  private static let heartRate = HKQuantityType(.heartRate)
  private static let beatsAMinute = HKUnit.count().unitDivided(by: .minute())
  /** The system says that a session has started or stopped in a moment, or not at all. */
  private static let patience: Duration = .seconds(10)

  var heard: (@MainActor (HealthEvent) -> Void)?
  private let store = HKHealthStore()
  private var session: HKWorkoutSession?
  private var builder: HKLiveWorkoutBuilder?
  private var turned: CheckedContinuation<Void, Never>?
  /** The session is being ended here, so its end is no loss. */
  private var isEnding = false

  var leave: HealthLeave {
    guard HKHealthStore.isHealthDataAvailable() else { return .refused }
    switch store.authorizationStatus(for: .workoutType()) {
    case .notDetermined: return .notAsked
    case .sharingAuthorized: return .given
    default: return .refused
    }
  }

  func ask() async -> HealthLeave {
    try? await store.requestAuthorization(
      toShare: [HKQuantityType.workoutType()], read: [HealthKitDoor.heartRate])
    return leave
  }

  func open(_ activity: WorkoutActivity) async -> Bool {
    let configuration = HKWorkoutConfiguration()
    configuration.activityType = HKWorkoutActivityType(rawValue: activity.number) ?? .other
    configuration.locationType = activity.isIndoors ? .indoor : .unknown
    guard let made = try? HKWorkoutSession(healthStore: store, configuration: configuration) else {
      return false
    }
    take(made)
    made.startActivity(with: Date())
    await turn { made.state == .running || made.state == .ended }
    guard session === made, made.state == .running else {
      if session === made { forget() }
      return false
    }
    return true
  }

  func record(from start: Moment) async -> Bool {
    guard let session, let builder else { return false }
    collect(session, builder)
    return (try? await builder.beginCollection(at: start.date)) != nil
  }

  func pause() { session?.pause() }
  func resume() { session?.resume() }

  func save(_ record: WorkoutRecord) async -> Bool {
    guard let session, let builder else { return false }
    isEnding = true
    if session.state == .running || session.state == .paused {
      // Apple asks for an end after the start, and a finish on the iPhone may be from a moment before it
      let end = record.endedAt.date
      session.stopActivity(with: max(end, session.startDate ?? end))
      await turn { session.state == .stopped || session.state == .ended }
    }
    let isSaved = await finish(builder, record)
    session.end()
    forget()
    return isSaved
  }

  func drop() {
    isEnding = true
    session?.end()
    builder?.discardWorkout()
    forget()
  }

  func recover() async -> RecoveredSession? {
    let found = await withCheckedContinuation { answer in
      store.recoverActiveWorkoutSession { session, _ in answer.resume(returning: session) }
    }
    guard let found else { return nil }
    let live = take(found)
    let start = live.startDate
    if start != nil { collect(found, live) }
    return RecoveredSession(
      recordingFrom: start.map(Moment.init(date:)), isPaused: found.state == .paused)
  }
}

extension HealthKitDoor {
  @discardableResult
  private func take(_ made: HKWorkoutSession) -> HKLiveWorkoutBuilder {
    let live = made.associatedWorkoutBuilder()
    made.delegate = self
    live.delegate = self
    (session, builder, isEnding) = (made, live, false)
    return live
  }

  private func forget() { (session, builder) = (nil, nil) }

  /** What Apple gathers for this kind of workout, the heart rate among it. */
  private func collect(_ session: HKWorkoutSession, _ builder: HKLiveWorkoutBuilder) {
    let source = HKLiveWorkoutDataSource(
      healthStore: store, workoutConfiguration: session.workoutConfiguration)
    source.enableCollection(for: HealthKitDoor.heartRate, predicate: nil)
    builder.dataSource = source
  }

  /** No answer to `finishWorkout` with no error is a workout that was saved while the watch is locked. */
  private func finish(_ builder: HKLiveWorkoutBuilder, _ record: WorkoutRecord) async -> Bool {
    do {
      try await builder.endCollection(at: record.endedAt.date)
      try await builder.addMetadata([
        WorkoutMark.minutes: record.minutes, WorkoutMark.type: record.type.rawValue,
      ])
      _ = try await builder.finishWorkout()
      return true
    } catch {
      builder.discardWorkout()
      return false
    }
  }

  /** Waits until the session has turned into what is asked, or the patience is over. */
  private func turn(until isDone: () -> Bool) async {
    let patience = Task { [weak self] in
      try? await Task.sleep(for: HealthKitDoor.patience)
      if !Task.isCancelled { self?.wakeTurn() }
    }
    if !isDone() { await withCheckedContinuation { turned = $0 } }
    patience.cancel()
  }

  private func wakeTurn() {
    turned?.resume()
    turned = nil
  }

  private func changed(_ one: HKWorkoutSession, to state: HKWorkoutSessionState) {
    guard one === session else { return }
    if state == .running || state == .stopped || state == .ended { wakeTurn() }
    if state == .ended && !isEnding { lose(.failed) }
  }

  private func failed(_ one: HKWorkoutSession, _ code: HKError.Code?) {
    guard one === session, !isEnding else { return }
    lose(code == .errorAnotherWorkoutSessionStarted ? .anotherApp : .failed)
  }

  /** Said once: Apple calls the failure first, and then the end that comes of it. */
  private func lose(_ why: SessionLoss) {
    isEnding = true
    heard?(.lost(why))
    wakeTurn()
  }

  private func read(_ one: HKLiveWorkoutBuilder) {
    guard one === builder, let rates = one.statistics(for: HealthKitDoor.heartRate),
      let last = rates.mostRecentQuantity(), let when = rates.mostRecentQuantityDateInterval()
    else { return }
    let beats = Int(last.doubleValue(for: HealthKitDoor.beatsAMinute).rounded())
    heard?(.heart(HeartReading(beats: beats, at: Moment(date: when.end))))
  }

  /** HealthKit calls from a queue of its own, one at a time; the order is kept. */
  private nonisolated func onMain(_ run: @escaping @MainActor () -> Void) {
    DispatchQueue.main.async { MainActor.assumeIsolated(run) }
  }
}

extension HealthKitDoor: HKWorkoutSessionDelegate, HKLiveWorkoutBuilderDelegate {
  nonisolated func workoutSession(
    _ workoutSession: HKWorkoutSession, didChangeTo toState: HKWorkoutSessionState,
    from fromState: HKWorkoutSessionState, date: Date
  ) {
    onMain { self.changed(workoutSession, to: toState) }
  }

  nonisolated func workoutSession(
    _ workoutSession: HKWorkoutSession, didFailWithError error: any Error
  ) {
    let code = (error as? HKError)?.code
    onMain { self.failed(workoutSession, code) }
  }

  nonisolated func workoutBuilder(
    _ workoutBuilder: HKLiveWorkoutBuilder, didCollectDataOf collectedTypes: Set<HKSampleType>
  ) {
    guard collectedTypes.contains(HKQuantityType(.heartRate)) else { return }
    onMain { self.read(workoutBuilder) }
  }

  nonisolated func workoutBuilderDidCollectEvent(_ workoutBuilder: HKLiveWorkoutBuilder) {}
}

extension Moment {
  init(date: Date) { self = Moment((date.timeIntervalSince1970 * 1_000).rounded()) }

  fileprivate var date: Date { Date(timeIntervalSince1970: Double(self) / 1_000) }
}
