// The watch's player against the phone's (src/watch/cases/player.json, written by the phone's own
// reducer): the same answer for every state and action, the same steps, the same count on the screen,
// the same end and the same day it is put away. When one of these fails, src/workouts/player.ts changed
// and PlayerActions.swift, PlayerSteps.swift or WorkoutEnd.swift has to say the same.

import XCTest

@testable import FourteenCore

/** The file, as it is written. */
struct PlayerCases: Decodable {
  struct Figures: Decodable {
    let awayMostMs: Moment
    let minutesFewest: Int
    let minutesMost: Int
  }

  /** A whole player with its workout named. */
  struct State: Decodable {
    let itemId: String?
    let type: CheckInType
    let workout: String
    let startedAt: Moment
    let touchedAt: Moment
    let index: Int
    let clock: Moment?
    let pausedAt: Moment?
    let pausedMs: Moment
    let finishedAt: Moment?
    let skipped: [Int]
    let programme: ProgrammeSession?
  }

  struct Action: Decodable {
    let type: String
    let now: Moment
    let step: Int?

    func read() throws -> PlayerAction {
      switch (type, step) {
      case ("done", let step?): return .done(step: step)
      case ("skip", let step?): return .skip(step: step)
      case ("pause", nil): return .pause
      case ("resume", nil): return .resume
      case ("tick", nil): return .tick
      case ("finish", nil): return .finish
      default: throw Contract.Missing(name: "the action \(type)")
      }
    }
  }

  struct Acted: Decodable {
    let name: String
    let state: State
    let action: Action
    let result: State
    let left: Int?
    let share: Double?
    let minutes: Int
  }

  struct Step: Decodable {
    let rest: Int?
    let move: String?
    let part: PartName?
    let round: Int?
    let rounds: Int?
    let number: Int?
    let seconds: Int?
  }

  struct Walk: Decodable {
    let workout: String
    let moves: Int
    let count: Int
    let steps: [Step]?
  }

  struct Start: Decodable {
    let name: String
    let now: Moment
    let state: State
  }

  struct End: Decodable {
    let name: String
    let state: State
    let minutes: Int
    let offer: String
    let said: Int
  }

  struct Stale: Decodable {
    let name: String
    let zone: String
    let state: State
    let now: Moment
    let stale: Bool
  }

  struct Day: Decodable {
    let zone: String
    let at: Moment
    let day: String
  }

  let figures: Figures
  let workouts: [String: Workout]
  let walks: [Walk]
  let starts: [Start]
  let actions: [Acted]
  let ends: [End]
  let stale: [Stale]
  let days: [Day]

  static func read() throws -> PlayerCases { try Contract.file("player.json", in: "cases") }

  func player(_ state: State) throws -> Player {
    Player(
      itemId: state.itemId, type: state.type, workout: try workout(state.workout),
      startedAt: state.startedAt, touchedAt: state.touchedAt, index: state.index,
      clock: state.clock, pausedAt: state.pausedAt, pausedMs: state.pausedMs,
      finishedAt: state.finishedAt, skipped: state.skipped, programme: state.programme)
  }

  func workout(_ name: String) throws -> Workout {
    guard let found = workouts[name] else { throw Contract.Missing(name: name) }
    return found
  }
}

final class PlayerCasesTests: XCTestCase {
  func testEveryActionAnswersAsThePhonesDoes() throws {
    let cases = try PlayerCases.read()
    XCTAssertGreaterThan(cases.actions.count, 200)
    for each in cases.actions {
      let from = try cases.player(each.state)
      let to = from.after(try each.action.read(), at: each.action.now)
      XCTAssertEqual(to, try cases.player(each.result), each.name)
      XCTAssertEqual(to.secondsLeft(at: each.action.now), each.left, each.name)
      XCTAssertEqual(to.minutesTaken, each.minutes, each.name)
      let share = to.shareLeft(at: each.action.now)
      XCTAssertEqual(share == nil, each.share == nil, each.name)
      XCTAssertEqual(share ?? 0, each.share ?? 0, accuracy: 1e-9, each.name)
    }
  }

  func testAWorkoutIsWalkedTheSame() throws {
    let cases = try PlayerCases.read()
    XCTAssertEqual(Set(cases.walks.map(\.workout)), Set(cases.workouts.keys))
    for walk in cases.walks {
      let workout = try cases.workout(walk.workout)
      let steps = workout.steps
      XCTAssertEqual(steps.count, walk.count, walk.workout)
      XCTAssertEqual(workout.moveCount, walk.moves, walk.workout)
      XCTAssertEqual(steps.compactMap(\.ofMove).count, walk.moves, walk.workout)
      for (step, told) in zip(steps, walk.steps ?? []) {
        XCTAssertEqual(step.clockSeconds, told.rest ?? told.seconds, walk.workout)
        XCTAssertEqual(step.ofMove?.move.name, told.move, walk.workout)
        XCTAssertEqual(step.ofMove?.part, told.part, walk.workout)
        XCTAssertEqual(step.ofMove?.round, told.round, walk.workout)
        XCTAssertEqual(step.ofMove?.rounds, told.rounds, walk.workout)
        XCTAssertEqual(step.ofMove?.number, told.number, walk.workout)
      }
    }
  }

  func testAWorkoutStartsTheSame() throws {
    let cases = try PlayerCases.read()
    XCTAssertGreaterThan(cases.starts.count, 7)
    for each in cases.starts {
      let state = each.state
      let made = WorkoutBody(
        itemId: state.itemId, type: state.type, writer: nil, programme: state.programme,
        workout: try cases.workout(state.workout))
      XCTAssertEqual(Player.starting(made, at: each.now), try cases.player(state), each.name)
    }
  }

  // The phone knows nothing of a workout thrown away: that is the watch's, because it is the watch that
  // would save it.
  func testItEndsTheSame() throws {
    let cases = try PlayerCases.read()
    for each in cases.ends {
      let player = try cases.player(each.state)
      XCTAssertEqual(player.minutesTaken, each.minutes, each.name)
      let said: WorkoutEnd =
        each.offer == "short" ? .short(minutes: each.said) : .counts(minutes: each.said)
      XCTAssertEqual(player.end, player.takenMs < 60_000 ? .thrownAway : said, each.name)
    }
    XCTAssertEqual(try cases.ends.filter { try cases.player($0.state).end == .thrownAway }.count, 3)
  }

  func testItIsPutAwayOnTheSameDay() throws {
    let cases = try PlayerCases.read()
    XCTAssertGreaterThan(cases.stale.count, 30)
    for each in cases.stale {
      let zone = try XCTUnwrap(TimeZone(identifier: each.zone))
      let isStale = try cases.player(each.state).isStale(at: each.now, in: zone)
      XCTAssertEqual(isStale, each.stale, "\(each.name), \(each.zone)")
    }
  }

  func testAMomentIsOnTheSameDay() throws {
    for each in try PlayerCases.read().days {
      let zone = try XCTUnwrap(TimeZone(identifier: each.zone))
      XCTAssertEqual(LocalDay.text(of: each.at, in: zone), each.day, "\(each.at), \(each.zone)")
    }
  }

  func testTheFiguresAreThePhones() throws {
    let figures = try PlayerCases.read().figures
    XCTAssertEqual(Player.awayMostMs, figures.awayMostMs)
    XCTAssertEqual(WorkoutEnd.minutesFewest, figures.minutesFewest)
    XCTAssertEqual(WorkoutEnd.minutesMost, figures.minutesMost)
  }
}
