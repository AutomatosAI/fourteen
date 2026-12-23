// The end of a workout (PRD-009 US-908): the mark, the minutes, and that it is today's session, or that it
// was too short for the week. What Apple Health made of it is said as soon as it is known.

import SwiftUI

struct EndedScreen: View {
  let over: Finishing
  @Environment(WatchHolder.self) private var watch

  var body: some View {
    switch FinishSays(over.end, saved: watch.session.isSaved(over.run)) {
    case .done(let took, let then):
      DoneScreen(done: took, then: then) { TickedLamp(across: $0) }
    case .fact(let said): FactScreen(said: said)
    }
  }
}

/** A lit lamp with a tick in it. */
private struct TickedLamp: View {
  let across: Double
  @Look private var look

  var body: some View {
    ZStack {
      if look.isDown { Circle().strokeBorder(look.accent, lineWidth: 2.5) } else { LitDisc(across: across) }
      Image(systemName: "checkmark")
        .font(.system(size: across * 0.46, weight: .heavy))
        .foregroundStyle(look.isDown ? look.full : Ink.onAccent)
    }
    .frame(width: across, height: across)
  }
}
