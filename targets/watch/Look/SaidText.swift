// The words as the watch draws them: a sentence in two tones (watch standard W2.2), and what a page is,
// beside the clock.

import SwiftUI

/** One text, its quiet part in the quiet ink. */
struct SaidText: View {
  let said: Said
  /** On the accent all of it is in the one ink that reads there. */
  var ink: Color?
  @Look private var look

  var body: some View { Text(written) }

  private var written: AttributedString {
    said.parts.reduce(into: AttributedString()) { all, part in
      var piece = AttributedString(part.text)
      piece.foregroundColor = ink ?? (part.isLoud ? look.full : look.quiet)
      all.append(piece)
    }
  }
}

/** What a page is, at the top left. */
struct PageTitle: View {
  let text: String
  @Look private var look

  var body: some View {
    Text(text)
      .font(look.font(15, 17, .semibold))
      .foregroundStyle(look.quiet)
      .lineLimit(1)
      .frame(width: PageTitle.room(on: look.size), alignment: .leading)
      .offset(x: look.size.margin, y: look.size.at(6, 11))
      .accessibilityAddTraits(.isHeader)
  }

  /** As far as the clock. */
  static func room(on size: WristSize) -> Double { size.at(86, 103) }
  static func end(on size: WristSize) -> Double { size.at(6, 11) + size.words(18, 20) }
}
