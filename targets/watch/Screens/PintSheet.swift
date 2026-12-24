// The pint button (PRD-009 US-907): asked once more, because other people see it (watch standard W4.4),
// and never kept for later. What came of it is said in a sentence. With the wrist down it is Today.

import SwiftUI

struct PintSheet: View {
  let group: String
  let figures: WristPages.Figures?
  @Environment(WatchHolder.self) private var watch
  @Environment(Front.self) private var front
  @State private var isAsking = false
  @State private var said: Said?
  @Look private var look

  var body: some View {
    if look.isDown {
      WholeScreen { if let figures { TodayFigures(figures: figures, isUnderKey: true) } }
    } else if let said {
      FactScreen(said: said)
    } else if isAsking {
      FactScreen(said: Said(.quiet(watch.isStillTrying ? Words.stillTrying : Words.pintAsking)))
    } else {
      AskScreen(
        question: Said(.loud(Words.pintAsk(group: group))), answers: .stacked,
        yes: Key(words: Words.pintTell, act: tell),
        no: Key(words: Words.notNow) { front.close(.pint) })
    }
  }

  private func tell() {
    isAsking = true
    Task { said = await watch.pint() }
  }
}
