// The List template (watch standard W2.1): what it is, and rows. The title stays beside the clock, and the
// rows go out of sight under it. One with no title is a sheet, and begins under the key that closes it. Each row is what its screen makes it.

import SwiftUI

struct ListScreen<Rows: View>: View {
  let title: String
  /** The space between the screen's sides and the rows. */
  var margin: Double?
  var gap: Double?
  @ViewBuilder let rows: () -> Rows
  @Look private var look

  var body: some View {
    WholeScreen {
      ScrollView {
        VStack(alignment: .leading, spacing: gap ?? look.size.at(5, 6)) { rows() }
          .frame(width: look.size.width - 2 * side, alignment: .leading)
          .padding(.top, top)
          .padding(.bottom, look.size.at(18, 26))
          .frame(width: look.size.width)
      }
      .contentMargins(.all, 0, for: .scrollContent)
      .ignoresSafeArea()
      .atFootInPictures()
      TitleBar(title: title, height: top)
    }
  }

  private var side: Double { margin ?? look.size.at(8, 10.5) }
  private var top: Double {
    title.isEmpty ? CloseKey.clear(on: look.size) : TitleBar.height(on: look.size)
  }
}

/** The title over what scrolls, black behind it as far as its foot and then no more. */
struct TitleBar: View {
  let title: String
  let height: Double
  @Look private var look

  static func height(on size: WristSize) -> Double {
    max(size.at(30, 42), PageTitle.end(on: size) + 6)
  }
  /** Nothing shows through the title itself. */
  private var solid: Double { min(max(PageTitle.end(on: look.size) / height, 0.75), 1) }

  var body: some View {
    ZStack(alignment: .topLeading) {
      LinearGradient(
        stops: [
          .init(color: Ink.ground, location: 0), .init(color: Ink.ground, location: solid),
          .init(color: Ink.ground.opacity(0), location: 1),
        ], startPoint: .top, endPoint: .bottom
      )
      .frame(width: look.size.width, height: height)
      .allowsHitTesting(false)
      .accessibilityHidden(true)
      PageTitle(text: title)
    }
  }
}
