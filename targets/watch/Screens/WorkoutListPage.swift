// The workouts there are on this watch (PRD-009 US-907): the next session of a programme or the last one
// done, first and in the accent, and then the person's book. A tap starts it, with what has to be asked
// first (StartSheet).

import SwiftUI

struct WorkoutListPage: View {
  let workouts: [WristPages.Ready]
  @Environment(WatchHolder.self) private var watch
  @Environment(Front.self) private var front

  var body: some View {
    if workouts.isEmpty {
      FactScreen(said: Words.noWorkouts)
    } else {
      ListScreen(title: Words.workout) {
        ForEach(workouts, id: \.id) { ready in
          Button {
            front.start(ready.id, on: watch)
          } label: {
            WorkoutRow(ready: ready, isMain: ready.id == workouts.first?.id && ready.as != .book)
          }
          .buttonStyle(RowStyle())
        }
      }
    }
  }
}

private struct WorkoutRow: View {
  let ready: WristPages.Ready
  let isMain: Bool
  @Look private var look

  var body: some View {
    VStack(alignment: .leading, spacing: 0) {
      if isMain { small(ready.as == .next ? Words.nextSession : Words.lastDone, ink: ink) }
      Text(ready.made.workout.title)
        .font(look.font(17, 20, .bold))
        .foregroundStyle(ink)
        .lineLimit(2)
        .fixedSize(horizontal: false, vertical: true)
      small(Words.minutesShort(ready.made.workout.minutes), ink: quiet)
      if ready.made.writer?.isCoach == true { small(Words.writtenByAI, ink: quiet) }
    }
    .padding(.horizontal, look.size.at(12, 15))
    .padding(.vertical, look.size.at(6, 8))
    .frame(maxWidth: .infinity, minHeight: look.size.at(48, 53), alignment: .leading)
    .background(shape.fill(ground))
    .overlay(shape.strokeBorder(look.isDown ? Ink.downLine : Color.clear, lineWidth: 1.5))
    .accessibilityElement(children: .combine)
  }

  private func small(_ text: String, ink: Color) -> some View {
    Text(text).font(look.font(13, 15, .semibold)).foregroundStyle(ink).lineLimit(1)
  }

  private var shape: RoundedRectangle {
    RoundedRectangle(cornerRadius: look.size.at(16, 18), style: .continuous)
  }
  private var isLit: Bool { isMain && !look.isDown }
  private var ink: Color { isLit ? Ink.onAccent : look.full }
  private var quiet: Color { isLit ? Ink.onAccent : look.quiet }
  private var ground: Color {
    if look.isDown { return Ink.ground }
    return isMain ? look.paint.accent : Ink.row
  }
}

/** A row gives way under the finger as a key does. */
struct RowStyle: ButtonStyle {
  func makeBody(configuration: Configuration) -> some View {
    configuration.label
      .opacity(configuration.isPressed ? 0.75 : 1)
      .scaleEffect(configuration.isPressed ? 0.98 : 1)
  }
}
