// Beside the move (PRD-009 US-908): how the others in the room are doing, each by an initial and how far
// they are, or what is next when nobody else is there. Marks that are not live go grey.

import SwiftUI

struct BesidePage: View {
  let screen: WorkoutScreen

  var body: some View {
    switch screen.beside {
    case .room(let people, let live): OthersScreen(people: people, isLive: live)
    case .next(let move): NextScreen(move: move)
    }
  }
}

private struct OthersScreen: View {
  let people: [RoomBody.Person]
  let isLive: Bool
  @Look private var look

  var body: some View {
    if people.isEmpty {
      FactScreen(said: Said(.quiet(Words.alone)))
    } else {
      ListScreen(title: Words.others, margin: look.size.margin, gap: look.size.at(8, 10)) {
        ForEach(Array(people.enumerated()), id: \.offset) { _, person in
          OtherRow(person: person, isLive: isLive)
        }
      }
    }
  }
}

private struct OtherRow: View {
  let person: RoomBody.Person
  let isLive: Bool
  @Look private var look

  var body: some View {
    HStack(spacing: look.size.at(8, 10)) {
      Initial(text: person.initial, across: look.size.at(28, 34))
      VStack(alignment: .leading, spacing: look.size.at(3, 4)) {
        HStack(spacing: 5) {
          SaidText(said: said, ink: isLive ? nil : look.quiet)
            .font(look.font(16, 19, .bold))
            .lineLimit(1)
            .minimumScaleFactor(0.8)
          if person.state == .done {
            Image(systemName: "checkmark.circle.fill")
              .font(look.font(14, 17, .bold))
              .foregroundStyle(isLive ? look.accent : look.quiet)
          }
        }
        Steps(done: isDone ? person.steps : person.step, all: person.steps, ink: ink)
          .frame(height: look.size.at(5, 6))
      }
    }
    .frame(minHeight: look.size.at(32, 38))
    .accessibilityElement(children: .ignore)
    .accessibilityLabel(spoken)
  }

  private var isDone: Bool { person.state == .done }

  private var said: Said {
    switch person.state {
    case .in: return Said(.quiet(Words.notStarted))
    case .going: return Words.steps(step: person.step, steps: person.steps)
    case .paused: return Said(.quiet(Words.paused))
    case .done: return Said(.loud(Words.finished))
    case .stopped: return Said(.quiet(Words.stopped))
    }
  }

  private var ink: Color {
    guard isLive else { return Ink.downLine }
    return isDone ? look.accent : look.full
  }

  private var spoken: String {
    let state = "\(person.initial), \(said.plain)"
    return isLive ? state : "\(state), \(Words.lastKnown)"
  }
}

/** How far somebody is, a mark for each step, or one bar where there are too many to tell apart. */
private struct Steps: View {
  static let most = 20

  let done: Int
  let all: Int
  let ink: Color
  @Look private var look

  var body: some View {
    if all <= Steps.most {
      HStack(spacing: 2) {
        ForEach(0..<all, id: \.self) { step in
          RoundedRectangle(cornerRadius: 1.5).fill(step < done ? ink : behind)
        }
      }
    } else {
      GeometryReader { space in
        ZStack(alignment: .leading) {
          Capsule().fill(behind)
          Capsule().fill(ink).frame(width: space.size.width * Double(done) / Double(all))
        }
      }
    }
  }

  private var behind: Color { look.isDown ? Ink.track : Ink.secondButton }
}

private struct NextScreen: View {
  let move: PlayerStep.OfMove?
  @Look private var look

  var body: some View {
    if let move {
      WholeScreen {
        PageTitle(text: Words.nextTitle)
        VStack(alignment: .leading, spacing: look.size.at(4, 6)) {
          Text(move.move.name)
            .font(look.font(22, 26, .bold))
            .foregroundStyle(look.full)
            .lineLimit(4)
            .minimumScaleFactor(0.8)
          Text(amount(move.move)).font(small).foregroundStyle(look.quiet)
          if move.rounds > 1 {
            Text(Words.round(round: move.round, rounds: move.rounds))
              .font(small)
              .foregroundStyle(look.quiet)
          }
        }
        .frame(width: look.size.width - 2 * look.size.margin, height: height, alignment: .leading)
        .offset(x: look.size.margin, y: top)
        .accessibilityElement(children: .combine)
      }
    } else {
      FactScreen(said: Said(.loud(Words.last)))
    }
  }

  private var small: Font { look.font(16, 19, .semibold) }
  private var top: Double { PageTitle.end(on: look.size) + 6 }
  private var height: Double { look.size.height - top - look.size.at(16, 24) }

  private func amount(_ move: Move) -> String {
    move.seconds.map(StepSays.time) ?? Words.reps(move.reps ?? 0)
  }
}
