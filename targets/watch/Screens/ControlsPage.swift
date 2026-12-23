// Pause, Skip and Finish (PRD-009 US-908). Finish ends the workout, so it stands apart from the two that
// do not, and is asked once more (watch standard W2.5, W4.4).

import SwiftUI

struct ControlsPage: View {
  let screen: WorkoutScreen
  @Environment(WatchHolder.self) private var watch
  @Environment(Front.self) private var front
  @Look private var look

  var body: some View {
    WholeScreen {
      PageTitle(text: screen.step.ofMove?.move.name ?? Words.rest, isLoud: true)
      HStack(spacing: look.size.at(6, 7)) {
        if screen.player.pausedAt == nil {
          key(Words.pause, "pause.fill", .main, .pause)
        } else {
          key(Words.carryOn, "play.fill", .main, .resume)
        }
        key(Words.skip, "forward.end.fill", .second, .skip(step: screen.player.index))
      }
      .frame(width: width, height: look.size.at(66, 80))
      .offset(x: left, y: max(look.size.at(34, 48), PageTitle.end(on: look.size) + 6))
      Button(Words.finish) { front.show(.finish) }
        .buttonStyle(KeyStyle(kind: .outline))
        .frame(width: width, height: look.size.at(46, 54))
        .offset(x: left, y: look.size.height - look.size.at(8, 16) - look.size.at(46, 54))
    }
  }

  private var left: Double { look.size.at(8, 10.5) }
  private var width: Double { look.size.width - 2 * left }

  private func key(
    _ words: String, _ sign: String, _ kind: KeyStyle.Kind, _ action: PlayerAction
  ) -> some View {
    Button {
      front.press(action, on: watch)
      // where what was pressed is seen
      front.step = .step
    } label: {
      VStack(spacing: look.size.at(3, 5)) {
        Image(systemName: sign).font(.system(size: look.size.at(18, 22), weight: .bold))
        Text(words)
      }
    }
    .buttonStyle(KeyStyle(kind: kind, corner: look.size.at(22, 26), words: (15, 18)))
  }
}

/** "Finish this workout now?" */
struct FinishSheet: View {
  @Environment(WatchHolder.self) private var watch
  @Environment(Front.self) private var front

  var body: some View {
    AskScreen(
      question: Said(.loud(Words.finishAsk)), answers: .stacked,
      yes: Key(words: Words.finish) {
        front.close(.finish)
        front.press(.finish, on: watch)
      }, no: Key(words: Words.keepGoing) { front.close(.finish) })
  }
}
