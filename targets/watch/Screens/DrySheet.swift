// "Dry today?" (PRD-009 US-907): the question, and then the lamp it lights, or a kind word. The answer
// goes to the iPhone when it can. A wrist is public, so with the wrist down this is Today and nothing of
// the question.

import SwiftUI

struct DrySheet: View {
  /** As the page under it has them now: the answer is in them as soon as it is given. */
  let figures: WristPages.Figures?
  @Environment(WatchHolder.self) private var watch
  @Environment(Front.self) private var front
  @Environment(\.accessibilityReduceMotion) private var isStill
  @State var answer: DryBody.Answer?
  @Look private var look

  /** Long enough to be read, and then Today is back by itself. */
  private static let shown = Duration.seconds(2.5)

  var body: some View {
    Group {
      if look.isDown {
        WholeScreen { if let figures { TodayFigures(figures: figures, isUnderKey: true) } }
      } else {
        switch answer {
        case nil:
          AskScreen(
            question: Said(.loud(Words.dryAsk)), isShort: true, answers: .beside,
            yes: Key(words: Words.yes) { say(.dry) }, no: Key(words: Words.no) { say(.drink) })
        case .drink?: FactScreen(said: Words.slip)
        case .dry?: if let week = figures?.week { LitScreen(week: week) }
        }
      }
    }
    .task(id: answer) {
      guard answer != nil, (try? await Task.sleep(for: DrySheet.shown)) != nil else { return }
      front.close(.dry)
    }
    // answered on the iPhone meanwhile, or the day is over
    .onChange(of: figures?.askDry) {
      if answer == nil && figures?.askDry == nil { front.close(.dry) }
    }
  }

  private func say(_ said: DryBody.Answer) {
    guard watch.answerDry(said) else { return front.close(.dry) }
    withAnimation(isStill ? nil : .spring(duration: 0.35)) { answer = said }
    if said == .dry && figures?.week == nil { front.close(.dry) }
  }
}

/** The lamps with the new one lit, and the new score. */
private struct LitScreen: View {
  let week: NoteBody.Week
  @Look private var look

  var body: some View {
    WholeScreen {
      LampRows(
        lit: week.score, all: week.outOf, isFresh: true, across: look.size.at(14.8, 16.8),
        apart: look.size.at(19.4, 22.1)
      )
      .placed(look.size.middle, look.size.at(72, 92))
      SaidText(said: Words.score(score: week.score, lamps: week.outOf))
        .font(look.font(34, 42, .heavy))
        .monospacedDigit()
        .fixedSize()
        .placed(look.size.middle, look.size.at(136, 172))
    }
    .accessibilityElement(children: .ignore)
    .accessibilityLabel(Words.scoreSaid(score: week.score, lamps: week.outOf))
  }
}
