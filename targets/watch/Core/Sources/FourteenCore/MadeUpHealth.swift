// Apple Health made up, for the tests, the previews and the pictures of the screens (PRD-009 US-908):
// what it is asked to do is kept in order, and a test says what comes of it. Not in a build that ships.

#if DEBUG || PICTURES
  import Foundation

  @MainActor
  final class MadeUpHealth: HealthDoor {
    enum Call: Equatable {
      case ask, pause, resume, drop, recover
      case open(WorkoutActivity)
      case record(from: Moment)
      case save(WorkoutRecord)
    }

    private(set) var calls: [Call] = []
    var heard: (@MainActor (HealthEvent) -> Void)?
    var leave: HealthLeave
    var answer = HealthLeave.given
    var opens = true
    var records = true
    var saves = true
    var kept: RecoveredSession?
    /** Run in the middle of opening, saving and asking, as the world goes on while the system works. */
    var meanwhile: (@MainActor () -> Void)?

    init(leave: HealthLeave = .given) { self.leave = leave }

    func ask() async -> HealthLeave {
      await did(.ask)
      leave = answer
      return leave
    }

    func open(_ activity: WorkoutActivity) async -> Bool {
      await did(.open(activity))
      return opens
    }

    func record(from start: Moment) async -> Bool {
      await did(.record(from: start))
      return records
    }

    func save(_ record: WorkoutRecord) async -> Bool {
      await did(.save(record))
      return saves
    }

    func recover() async -> RecoveredSession? {
      await did(.recover)
      return kept
    }

    func pause() { calls.append(.pause) }
    func resume() { calls.append(.resume) }
    func drop() { calls.append(.drop) }

    private func did(_ call: Call) async {
      calls.append(call)
      await Task.yield()
      let now = meanwhile
      meanwhile = nil
      now?()
    }
  }

  /** Time stands still until it is moved. */
  @MainActor
  final class MadeUpClock: WatchClock {
    private struct CalledOff: Error {}
    private struct Wait {
      let id: UUID
      let until: Moment
      let wake: CheckedContinuation<Void, any Error>
    }

    let zone: TimeZone
    private var time: Moment
    private var waits: [Wait] = []

    init(at start: Moment, in zone: TimeZone = .current) {
      time = start
      self.zone = zone
    }

    func now() -> Moment { time }

    func wait(until moment: Moment) async throws {
      let id = UUID()
      try await withTaskCancellationHandler {
        try await self.sleep(id, until: moment)
      } onCancel: {
        Task { @MainActor in self.callOff(id) }
      }
    }

    private func sleep(_ id: UUID, until moment: Moment) async throws {
      try Task.checkCancellation()
      if time >= moment { return }
      try await withCheckedThrowingContinuation { (wake: CheckedContinuation<Void, any Error>) in
        self.waits.append(Wait(id: id, until: moment, wake: wake))
      }
    }

    private func callOff(_ id: UUID) {
      guard let index = waits.firstIndex(where: { $0.id == id }) else { return }
      waits.remove(at: index).wake.resume(throwing: CalledOff())
    }

    /** Moves the time on, stopping at each wait that falls due on the way. */
    func move(to end: Moment) async {
      await rest()
      while let next = waits.map(\.until).min(), next <= end {
        time = max(time, next)
        let due = waits.filter { $0.until <= time }
        waits.removeAll { $0.until <= time }
        due.forEach { $0.wake.resume() }
        await rest()
      }
      time = max(time, end)
      await rest()
    }

    /** Lets everything that can go on, go on. */
    func rest() async {
      for _ in 0..<20 { await Task.yield() }
    }
  }

  @MainActor
  final class MadeUpLostRun: LostRunKeeping {
    var run: String?
    init(_ run: String? = nil) { self.run = run }
  }
#endif
