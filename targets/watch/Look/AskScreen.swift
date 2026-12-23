// The Ask template (watch standard W2.1): the question, and two answers. A short question is in the middle
// with the answers side by side; a longer one is read from the left. The answer with the accent is first.
// Two that are not alike in weight stand one over the other.

import SwiftUI

struct AskScreen: View {
  enum Answers {
    case beside
    case stacked
  }

  let question: Said
  /** Three words or so: larger, and in the middle. */
  var isShort = false
  let answers: Answers
  let yes: Key
  let no: Key
  @Look private var look

  var body: some View {
    WholeScreen {
      ViewThatFits(in: .vertical) {
        if isShort { words(24, 30) } else { words(17, 21) }
        if isShort { words(20, 25) } else { words(15, 18) }
        words(14, 17)
        ScrollView { words(15, 18) }
      }
      .frame(width: look.size.width - 2 * side, height: room, alignment: isShort ? .center : .leading)
      .offset(x: side, y: top)
      keys
        .frame(width: look.size.width - 2 * margin, height: keysHeight)
        .offset(x: margin, y: look.size.height - bottom - keysHeight)
    }
  }

  private var side: Double { look.size.at(14, 24) }
  private var margin: Double { look.size.at(8, 10.5) }
  private var bottom: Double { answers == .beside ? look.size.at(8, 16) : look.size.at(6, 12) }
  /** A short one is in the middle, clear of the key that closes the sheet. */
  private var top: Double { isShort ? look.size.at(32, 42) : CloseKey.end(on: look.size) }
  private var room: Double { look.size.height - bottom - keysHeight - top - look.size.at(3, 5) }
  private var gap: Double { answers == .beside ? look.size.at(6, 7) : look.size.at(5, 7) }
  private var keysHeight: Double {
    answers == .beside ? look.size.at(54, 56) : 2 * look.size.at(44, 50) + gap
  }

  private func words(_ small: Double, _ large: Double) -> some View {
    SaidText(said: question)
      .font(look.font(small, large, .bold))
      .multilineTextAlignment(isShort ? .center : .leading)
      .fixedSize(horizontal: false, vertical: true)
      .frame(maxWidth: .infinity, alignment: isShort ? .center : .leading)
  }

  @ViewBuilder
  private var keys: some View {
    if answers == .beside {
      HStack(spacing: gap) { both }
    } else {
      VStack(spacing: gap) { both }
    }
  }

  /** "Not now" has to stand in half the screen. */
  private var keyWords: (small: Double, large: Double) {
    if isShort { return (22, 26) }
    return answers == .beside ? (15, 18) : (17, 20)
  }

  @ViewBuilder
  private var both: some View {
    Button(yes.words, action: yes.act).buttonStyle(KeyStyle(kind: .main, words: keyWords))
    Button(no.words, action: no.act).buttonStyle(KeyStyle(kind: .second, words: keyWords))
  }
}
