// The week's lamps as a face has them (PRD-009 US-910): in two rows, round a ring, or typed along a
// corner's curve. The accent is theirs alone, and on a face of one colour they take that.

import SwiftUI
import WidgetKit

struct FaceLamps {
  static let columns = 7

  let lit: Int
  let all: Int
  let paint: FacePaint
  let isDown: Bool

  private var accent: Color { isDown ? paint.accentDown : paint.accent }
  private var line: Color { isDown ? FaceInk.downLine : FaceInk.unlitLine }

  func rows(across: Double, apart: Double) -> some View {
    VStack(alignment: .leading, spacing: apart - across) {
      ForEach(0..<((all + FaceLamps.columns - 1) / FaceLamps.columns), id: \.self) { row in
        HStack(spacing: apart - across) {
          ForEach(row * FaceLamps.columns..<min(all, (row + 1) * FaceLamps.columns), id: \.self) {
            lamp($0, across: across)
          }
        }
      }
    }
    .widgetAccentable()
  }

  /** From the top, the way a clock goes. */
  var ring: some View {
    GeometryReader { space in
      let side = min(space.size.width, space.size.height)
      let across = side * 0.128
      let radius = (side - across) / 2 - side * 0.02
      ForEach(0..<all, id: \.self) { index in
        let turn = 2 * Double.pi * Double(index) / Double(all)
        lamp(index, across: across)
          .position(
            x: space.size.width / 2 + radius * sin(turn),
            y: space.size.height / 2 - radius * cos(turn))
      }
    }
    .widgetAccentable()
  }

  /** The curve takes text and no drawing. */
  var typed: Text {
    var text = AttributedString(String(repeating: "●", count: lit))
    text.foregroundColor = accent
    var rest = AttributedString(String(repeating: "○", count: all - lit))
    rest.foregroundColor = line
    return Text(text + rest)
  }

  @ViewBuilder
  private func lamp(_ index: Int, across: Double) -> some View {
    if index < lit {
      Circle().fill(accent).frame(width: across, height: across)
    } else {
      Circle().strokeBorder(line, lineWidth: max(1, across * 0.1)).frame(width: across, height: across)
    }
  }
}
