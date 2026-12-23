// The Done template (watch standard W2.1): a mark, what was done with its one figure, and a quiet line.

import SwiftUI

struct DoneScreen<Mark: View>: View {
  let done: String
  let then: String
  /** How large the mark is across, from the size of the watch. */
  @ViewBuilder let mark: (Double) -> Mark
  @Look private var look

  var body: some View {
    WholeScreen {
      mark(across)
        .placed(look.size.middle, look.size.at(68, 85))
        .accessibilityHidden(true)
      VStack(spacing: look.size.at(1, 2)) {
        Text(done).foregroundStyle(look.full)
        Text(then).foregroundStyle(look.quiet)
      }
      .font(look.font(17, 21, .bold))
      .multilineTextAlignment(.center)
      .minimumScaleFactor(0.7)
      .frame(width: look.size.width - look.size.at(20, 30), height: height, alignment: .top)
      .offset(x: look.size.at(10, 15), y: top)
      .accessibilityElement(children: .combine)
    }
  }

  private var across: Double { look.size.at(54, 67.5) }
  private var top: Double { look.size.at(114, 142) }
  private var height: Double { look.size.height - top - look.size.at(8, 14) }
}
