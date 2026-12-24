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
  /** What is being done, and not only what the page is: as large and as bright as over the count. */
  var isLoud = false
  @Look private var look

  var body: some View {
    Text(text)
      .font(isLoud ? look.font(17, 20, .bold) : look.font(15, 17, .semibold))
      .foregroundStyle(isLoud ? look.full : look.quiet)
      .lineLimit(1)
      .frame(width: PageTitle.room(on: look.size), alignment: .leading)
      .offset(x: look.size.margin, y: PageTitle.top(on: look.size))
      .accessibilityAddTraits(.isHeader)
  }

  /** As far as the clock. */
  static func room(on size: WristSize) -> Double { size.at(86, 103) }
  /** Its middle is the clock's, which larger words leave where it is. */
  static func top(on size: WristSize) -> Double {
    size.at(6, 14.7) - (size.words(18, 20) - size.at(18, 20)) / 2
  }
  static func end(on size: WristSize) -> Double { top(on: size) + size.words(18, 20) }
}

/** The key the system puts at the top left of a sheet, to close it. */
enum CloseKey {
  /** Its foot. Words that may reach the left side begin under it. */
  static func end(on size: WristSize) -> Double { size.at(40, 54) }
  /** Where what scrolls begins: the system fades whatever is nearer to the key than this. */
  static func clear(on size: WristSize) -> Double { end(on: size) + size.at(10, 12) }
}
