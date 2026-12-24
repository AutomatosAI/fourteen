// The Fact template (watch standard W2.1): one sentence, large, in the middle of the screen, as large as it
// fits. A long one with large words scrolls.

import SwiftUI

struct FactScreen: View {
  let said: Said
  @Look private var look

  var body: some View {
    WholeScreen {
      ViewThatFits(in: .vertical) {
        words(22, 26)
        words(19, 23)
        words(16, 19)
        ScrollView { words(16, 19).padding(.vertical, look.size.at(10, 12)) }
      }
      .frame(width: room, height: height, alignment: .leading)
      .offset(x: left, y: top)
    }
  }

  private var left: Double { look.size.at(16, 28) }
  private var room: Double { look.size.width - left - look.size.at(10, 18) }
  private var top: Double { CloseKey.end(on: look.size) }
  /** As much is left under it as makes its middle the frame's. */
  private var height: Double { look.size.height - top - look.size.at(20, 32) }

  private func words(_ small: Double, _ large: Double) -> some View {
    SaidText(said: said)
      .font(look.font(small, large, .bold))
      .fixedSize(horizontal: false, vertical: true)
      .frame(maxWidth: .infinity, alignment: .leading)
  }
}
