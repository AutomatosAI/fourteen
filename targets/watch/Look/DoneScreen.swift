// The Done template (watch standard W2.1): a mark, what was done with its one figure, and a quiet line. For a
// long line, or larger words, the mark is smaller; what still does not fit scrolls.

import SwiftUI

struct DoneScreen<Mark: View>: View {
  let done: String
  let then: String
  /** How large the mark is across, from the size of the watch. */
  @ViewBuilder let mark: (Double) -> Mark
  @Look private var look

  var body: some View {
    WholeScreen {
      ViewThatFits(in: .vertical) {
        whole(mark: 1, apart: look.size.at(19, 23.25))
        whole(mark: 0.6, apart: look.size.at(8, 12))
        ScrollView { whole(mark: 0.6, apart: look.size.at(8, 12)).padding(.bottom, bottom) }
      }
      .frame(width: look.size.width, height: look.size.height - top - bottom, alignment: .top)
      .offset(y: top)
    }
  }

  /** From the top: the mark, as drawn or smaller, and the words under it, all of them. */
  private func whole(mark share: Double, apart: Double) -> some View {
    VStack(spacing: apart) {
      mark(across * share)
        .frame(width: across * share, height: across * share)
        .accessibilityHidden(true)
      VStack(spacing: look.size.at(1, 2)) {
        Text(done).foregroundStyle(look.full)
        Text(then).foregroundStyle(look.quiet)
      }
      .font(look.font(17, 21, .bold))
      .multilineTextAlignment(.center)
      .fixedSize(horizontal: false, vertical: true)
      .frame(width: look.size.width - look.size.at(20, 30))
      .accessibilityElement(children: .combine)
    }
    .frame(maxWidth: .infinity)
  }

  private var across: Double { look.size.at(54, 67.5) }
  private var top: Double { look.size.at(41, 51.25) }
  private var bottom: Double { look.size.at(8, 14) }
}
