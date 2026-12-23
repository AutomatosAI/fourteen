// The keys (watch standard W2.5, W4.1): capsules, never under 44 points. One is the main one and has the
// accent. With the wrist down each is only its outline, and a pressed one gives way under the finger.

import SwiftUI

struct KeyStyle: ButtonStyle {
  enum Kind {
    /** The accent: the one thing to press. */
    case main
    case second
    /** Black, on a disc that is the accent. */
    case onDisc
    /** The one that ends something. */
    case outline
  }

  let kind: Kind
  var corner: Double?
  var words = (small: 17.0, large: 20.0)
  /** Two for a sentence, where words are larger; the key is taller then. */
  var lines = 1

  func makeBody(configuration: Configuration) -> some View {
    KeyFace(
      kind: kind, corner: corner, words: words, lines: lines, isPressed: configuration.isPressed
    ) {
      configuration.label
    }
  }
}

private struct KeyFace<Label: View>: View {
  let kind: KeyStyle.Kind
  let corner: Double?
  let words: (small: Double, large: Double)
  let lines: Int
  let isPressed: Bool
  @ViewBuilder let label: () -> Label
  @Look private var look

  var body: some View {
    label()
      .font(look.font(words.small, words.large, .bold))
      .foregroundStyle(ink)
      .lineLimit(lines)
      .multilineTextAlignment(.center)
      .minimumScaleFactor(0.7)
      .padding(.horizontal, 6)
      .frame(maxWidth: .infinity, maxHeight: .infinity)
      .background(shape.fill(ground))
      .overlay(shape.strokeBorder(line, lineWidth: 2))
      .contentShape(shape)
      .opacity(isPressed ? 0.75 : 1)
      .scaleEffect(isPressed ? 0.96 : 1)
  }

  private var shape: RoundedRectangle {
    RoundedRectangle(cornerRadius: corner ?? look.size.height, style: .continuous)
  }

  private var ink: Color {
    if look.isDown { return look.full }
    return kind == .main ? Ink.onAccent : Ink.full
  }

  private var ground: Color {
    if look.isDown { return Ink.ground }
    switch kind {
    case .main: return look.paint.accent
    case .second: return Ink.secondButton
    case .onDisc, .outline: return Ink.ground
    }
  }

  private var line: Color {
    if look.isDown { return Ink.downLine }
    return kind == .outline ? Ink.full : Color.clear
  }
}

/** One key: its words, and what it does. */
struct Key {
  let words: String
  let act: @MainActor () -> Void
}
