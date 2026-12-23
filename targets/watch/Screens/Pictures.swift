// Every screen with a made-up week and a made-up workout, for the pictures a simulator takes of them
// (.github/workflows/watch-pictures.yml): the real screens over a real WatchHolder, whose link, store and
// Apple Health are made up. PICTURE names the one to show. Compiled for the pictures alone, never into a
// build that ships.

#if PICTURES
  import SwiftUI

  /** How the wrist is said to be. A page and a sheet ask the system again, not what is made up round them,
      so every drawing asks here too (LookNow.swift). */
  enum MadeUpWrist {
    static let isDown = ProcessInfo.processInfo.environment["DOWN"] != nil
    static let isLarge = ProcessInfo.processInfo.environment["LARGE"] != nil
  }

  struct PictureScreen: View {
    @Environment(\.scenePhase) private var phase
    @State private var watch: WatchHolder
    @State private var front: Front
    private let picture: Picture

    init() {
      let told = ProcessInfo.processInfo.environment
      let picture = Picture(rawValue: told["PICTURE"] ?? "") ?? .today
      self.picture = picture
      _watch = State(initialValue: MadeUpWatch(picture, look: told["LOOK"] ?? "").holder)
      _front = State(initialValue: picture.front)
    }

    var body: some View {
      let told = ProcessInfo.processInfo.environment
      shown
        .environment(watch)
        .environment(\.isLuminanceReduced, MadeUpWrist.isDown)
        .dynamicTypeSize(MadeUpWrist.isLarge ? .accessibility3 : .large)
        .defaultScrollAnchor(picture.isAtFoot ? .bottom : nil)
        .task(id: phase) { if phase == .active { await say(told["READY"]) } }
    }

    /** That it has been on the screen for long enough, sheet and all: scripts/watch-pictures.sh waits for
        this file. */
    private func say(_ ready: String?) async {
      guard let ready, (try? await Task.sleep(for: .seconds(3))) != nil else { return }
      _ = FileManager.default.createFile(atPath: ready, contents: nil)
    }

    @ViewBuilder
    private var shown: some View {
      switch picture {
      case .lit:
        WithLook(paint: .ordinary) { DrySheet(figures: figures, answer: .dry) }.environment(front)
      case .faces:
        #if FACES
          FacePictures(isDown: MadeUpWrist.isDown)
        #else
          EmptyView()
        #endif
      default: RootScreen(front: front)
      }
    }

    private var figures: WristPages.Figures? {
      guard case .pages(let pages) = watch.showing(at: watch.now) else { return nil }
      return pages.figures
    }
  }

  enum Picture: String {
    case today, keys, answered, noweek, dry, lit, slip, pint, away, workouts, noworkouts, group, open
    case over, health, healthkey, reps, hundred, timed, halfhour, rest, restlong, next, last, long
    case longtimed, worst, controls, paused, finish, others, awayreps, awaytimed, ended, notsaved, short
    case thrown, faces

    /** What is under the first screen of it, scrolled to. */
    var isAtFoot: Bool { self == .keys || self == .healthkey }

    @MainActor var front: Front {
      let front = Front()
      switch self {
      case .workouts, .noworkouts: front.page = .workout
      case .group: front.page = .group
      case .dry: front.show(.dry)
      case .slip: front.show(.said(Words.slip))
      case .pint: front.show(.pint)
      case .away: front.show(.said(Words.pintAway))
      case .over: front.show(.start(MadeUpWatch.legs))
      case .health, .healthkey: front.show(.up(.askHealth(run: MadeUpWatch.run)))
      case .finish: front.show(.finish)
      case .controls: front.step = .controls
      case .others, .next, .last: front.step = .beside
      default: break
      }
      return front
    }
  }

  @MainActor
  struct MadeUpWatch {
    static let run = "run-0000000000000001"
    static let legs = "workout-000000000legs"

    let holder: WatchHolder

    init(_ picture: Picture, look: String) {
      let now = Moment(date: Date())
      let wire = FakeWire()
      wire.isNear = ![.awayreps, .awaytimed].contains(picture)
      let tools = LinkTools(
        now: { Moment(date: Date()) }, zone: { .current }, newId: { UUID().uuidString.lowercased() },
        later: { _, _ in }, log: { _ in })
      let made = MadeUpWeek(picture, look: look, now: now)
      let store = PictureShelf()
      store.text = try? made.wrist.text()
      let health = MadeUpHealth(
        leave: [.health, .healthkey, .over].contains(picture) ? .notAsked : .given)
      holder = WatchHolder(
        link: WatchLink(
          port: LinkPort(wire: wire, tools: tools), store: store, face: PictureShelf()),
        workout: WorkoutRunner(
          door: health, clock: MadeUpClock(at: now), lost: MadeUpLostRun(), play: { _ in }))
      holder.start()
      wire.hears(.opened)
      guard [.reps, .timed, .rest, .worst].contains(picture) else { return }
      // a while ahead, so that it is still a fresh one when the picture is taken
      Task {
        try? await Task.sleep(for: .seconds(1))
        health.heard?(.heart(.init(beats: 128, at: now + 600_000)))
      }
    }
  }

  @MainActor
  private final class PictureShelf: LinkShelf {
    var text: String?
    func read() -> String? { text }
    func write(_ text: String?) -> Bool {
      self.text = text
      return true
    }
  }

  /** What the made-up iPhone has said, as this watch keeps it. */
  private struct MadeUpWeek {
    let wrist: Wrist

    init(_ picture: Picture, look: String, now: Moment) {
      guard picture != .open else {
        wrist = .nobody
        return
      }
      let ids = picture == .noworkouts ? [] : [MadeUpWatch.legs, "row", "push", "walk"].map(MadeUpWeek.id)
      let shelf = zip(ids, MadeUpWeek.titles).map { id, made in
        (id, MadeUpWeek.workout(made.title, made.minutes, writer: made.writer))
      }
      let underway = MadeUpWeek.underway(picture, at: now)
      wrist = Wrist(
        mark: "mark-of-tom-00000001",
        note: MadeUpWeek.note(picture, look: look, now: now, workouts: ids),
        workouts: Dictionary(uniqueKeysWithValues: shelf), underway: underway,
        room: picture == .others ? KeptRoom(body: MadeUpWeek.room, at: now) : nil, lastWord: now)
    }

    private static func id(_ name: String) -> String {
      name.count > 16 ? name : "workout-of-tom-\(name)-0001"
    }

    private static let titles: [(title: String, minutes: Int, writer: WorkoutWriter?)] = [
      ("Legs and core", 32, .trainer), ("Row and press", 28, .app), ("Push-ups", 15, .trainer),
      ("Long walk", 40, nil),
    ]

    private static func note(
      _ picture: Picture, look: String, now: Moment, workouts: [String]
    ) -> NoteBody {
      let today = LocalDay.text(of: now, in: .current)
      let table = [("B", 13), ("S", 12), ("T", 10), ("D", 9), ("M", 8)]
      return NoteBody(
        day: today, look: look, group: NoteBody.Group(id: "g-1", name: "The lads"),
        week: picture == .noweek
          ? nil : NoteBody.Week(score: picture == .lit ? 11 : 10, outOf: 14),
        sessions: NoteBody.Sessions(done: 3, target: 4), trainedToday: 3,
        askDry: picture == .answered || picture == .lit ? nil : today, voice: false,
        table: table.enumerated().map { place, row in
          NoteBody.TableRow(
            place: place + 1, initial: row.0, score: row.1, you: row.0 == "T", crown: place == 0)
        },
        workouts: workouts.enumerated().map {
          NoteBody.ShelfRow(id: $0.element, as: $0.offset == 0 ? .next : .book)
        },
        handled: [])
    }

    private static let room = RoomBody(
      run: MadeUpWatch.run, live: true,
      people: [
        RoomBody.Person(initial: "B", state: .done, step: 14, steps: 14),
        RoomBody.Person(initial: "S", state: .going, step: 9, steps: 14),
        RoomBody.Person(initial: "D", state: .paused, step: 6, steps: 14),
        RoomBody.Person(initial: "M", state: .going, step: 4, steps: 14),
      ])
  }

  // The workout that is going, when there is one.
  extension MadeUpWeek {
    private static func workout(
      _ title: String, _ minutes: Int, writer: WorkoutWriter?, moves: [Move]? = nil
    ) -> WorkoutBody {
      let moves = moves ?? [move("Squats", reps: 12), move("Plank", seconds: 45)]
      return WorkoutBody(
        itemId: nil, type: .strength, writer: writer, programme: nil,
        workout: Workout(
          kind: .workout, title: title, minutes: minutes, kit: [],
          parts: [WorkoutPart(part: .main, rounds: 1, moves: moves)]))
    }

    private static func move(
      _ name: String, reps: Int? = nil, seconds: Int? = nil, rest: Int = 45
    ) -> Move {
      Move(name: name, reps: reps, seconds: seconds, rest: rest, note: nil)
    }

    private static let long = "Marching on the spot with arm swings"

    /** Its moves, the first the one that is shown, or the one before the rest that is. */
    private static func moves(_ picture: Picture) -> [Move]? {
      let last = move("Press-ups", reps: 10)
      switch picture {
      case .reps, .awayreps, .controls, .finish, .others, .over, .health, .healthkey:
        return [move("Squats", reps: 12), last]
      case .hundred: return [move("Skips", reps: 100), last]
      case .timed, .awaytimed, .paused: return [move("Plank", seconds: 45), last]
      case .halfhour: return [move("Easy run", seconds: 1_800), last]
      case .rest: return [move("Squats", reps: 12), last]
      case .next, .restlong: return [move("Squats", reps: 12), move(long, seconds: 45)]
      case .last: return [move("Squats", reps: 12)]
      case .long: return [move(long, reps: 12), last]
      case .longtimed: return [move(long, seconds: 45), last]
      case .worst: return [move(long, seconds: 1_800), last]
      case .ended, .notsaved, .short, .thrown: return [move("Squats", reps: 12), last]
      default: return nil
      }
    }

    private static func underway(_ picture: Picture, at now: Moment) -> Underway? {
      guard let moves = moves(picture) else { return nil }
      let isPlain = [.hundred, .halfhour, .rest, .restlong, .long, .longtimed].contains(picture)
      let made = workout("Legs and core", 32, writer: isPlain ? nil : .trainer, moves: moves)
      let isWhole = picture == .ended || picture == .notsaved
      let minutes: Moment = isWhole ? 32 : picture == .short ? 14 : 0
      let isOver = isWhole || picture == .short || picture == .thrown
      var player = Player.starting(made, at: now - minutes * 60_000)
      if picture == .rest || picture == .restlong { player = player.after(.done(step: 0), at: now) }
      if picture == .paused { player = player.after(.pause, at: now + 6_000) }
      if isOver { player = player.after(.finish, at: now) }
      let state = StateBody(run: MadeUpWatch.run, turn: 1, rev: 0, writer: made.writer, player: player)
      return Underway(
        state: state, isMine: ![.awayreps, .awaytimed].contains(picture), at: now, isTold: false,
        isSaved: isWhole ? picture == .ended : nil)
    }
  }
#endif

#if PICTURES && FACES
  import WidgetKit

  /** The four places a face has, at the sizes the smallest watch gives them, and a day with no note. */
  struct FacePictures: View {
    let isDown: Bool
    private let week = FaceShows.week(lit: 10, all: 14, look: "")

    var body: some View {
      VStack(spacing: 6) {
        HStack(spacing: 12) {
          WeekDrawing(shows: week, family: .accessoryCircular).frame(width: 42, height: 42)
          WeekDrawing(shows: week, family: .accessoryCorner).frame(width: 36, height: 36)
          StartFace().frame(width: 42, height: 42)
        }
        WeekDrawing(shows: week, family: .accessoryInline)
        WeekDrawing(shows: week, family: .accessoryRectangular).frame(width: 162, height: 69)
        WeekDrawing(shows: .openTheApp, family: .accessoryRectangular).frame(width: 162, height: 24)
      }
      .environment(\.isLuminanceReduced, isDown)
    }
  }
#endif
