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
        if isShort { asked(24, 30) } else { asked(17, 21) }
        if isShort { asked(20, 25) } else { asked(15, 18) }
        asked(14, 17)
        // all of the question before its answers: they come up under it
        ScrollView {
          VStack(spacing: apart) {
            words(15, 18).padding(.horizontal, side)
            keys
          }
          .padding(.top, CloseKey.clear(on: look.size))
          .padding(.bottom, bottom)
        }
        .contentMargins(.all, 0, for: .scrollContent)
        .ignoresSafeArea()
      }
      .frame(width: look.size.width, height: look.size.height)
    }
  }

  /** The question, in what the answers leave of the screen or more, and then too tall for it. */
  private func asked(_ small: Double, _ large: Double) -> some View {
    VStack(spacing: apart) {
      words(small, large)
        .padding(.horizontal, side)
        .frame(minHeight: room, alignment: isShort ? .center : .leading)
      keys
    }
    .padding(.top, top)
    .padding(.bottom, bottom)
  }

  private var side: Double { look.size.at(14, 24) }
  private var margin: Double { look.size.at(8, 10.5) }
  private var bottom: Double { answers == .beside ? look.size.at(8, 16) : look.size.at(6, 12) }
  /** A short one is in the middle, clear of the key that closes the sheet. */
  private var top: Double { isShort ? look.size.at(32, 42) : CloseKey.end(on: look.size) }
  /** A hair less than there is, so that a question that fits is not taken for one that does not. */
  private var room: Double { look.size.height - bottom - keysHeight - top - apart - 0.1 }
  private var apart: Double { look.size.at(3, 5) }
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

  private var keys: some View {
    Group {
      if answers == .beside {
        HStack(spacing: gap) { both }
      } else {
        VStack(spacing: gap) { both }
      }
    }
    .frame(width: look.size.width - 2 * margin, height: keysHeight)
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
