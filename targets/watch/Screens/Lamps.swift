// The week as lamps (PRD-009 US-907): one for each, seven to a row, lit from the first. A lit one is
// rounder and brighter at its top and glows a little; one that is not is a hole with a line round it, so
// they are told apart with no colour at all. The digits of the score are dots of the same family.

import SwiftUI

struct Lamp: View {
  enum Kind {
    case lit, unlit
    /** Today's, still to be answered. Never with the wrist down. */
    case waiting
    /** The one just lit. */
    case fresh
  }

  let kind: Kind
  let across: Double
  @Look private var look

  var body: some View {
    drawing.frame(width: across, height: across)
  }

  @ViewBuilder
  private var drawing: some View {
    if kind == .lit || kind == .fresh {
      lit
    } else {
      let isWaiting = kind == .waiting && !look.isDown
      Circle()
        .fill(look.isDown ? Ink.ground : Ink.unlitHole)
        .overlay(
          Circle().strokeBorder(
            isWaiting ? Ink.full : look.isDown ? Ink.downLine : Ink.unlitLine,
            lineWidth: isWaiting ? 2 : 1.2))
    }
  }

  @ViewBuilder
  private var lit: some View {
    if look.isDown {
      Circle().fill(look.paint.accentDown)
    } else {
      LitDisc(across: across)
        .scaleEffect(kind == .fresh ? 1.35 : 1)
        .overlay {
          if kind == .fresh {
            Circle().strokeBorder(Ink.full, lineWidth: 2).scaleEffect(1.6)
          }
        }
    }
  }
}

/** A lit lamp of any size, its light round it. */
struct LitDisc: View {
  let across: Double
  @Look private var look

  var body: some View {
    let paint = look.paint
    Circle()
      .fill(
        RadialGradient(
          colors: [paint.lampTop, paint.accent], center: UnitPoint(x: 0.5, y: 0.3),
          startRadius: 0, endRadius: across * 0.55)
      )
      .background {
        Circle().fill(paint.accent.opacity(0.4)).scaleEffect(1.3).blur(radius: across * 0.2)
      }
      .frame(width: across, height: across)
  }
}

/** Every lamp of the week, in rows of seven. */
struct LampRows: View {
  static let columns = 7

  let lit: Int
  let all: Int
  var isWaiting = false
  /** The last one lit has only just been. */
  var isFresh = false
  let across: Double
  let apart: Double

  var body: some View {
    VStack(alignment: .leading, spacing: apart - across) {
      ForEach(0..<rows, id: \.self) { row in
        HStack(spacing: apart - across) {
          ForEach(row * LampRows.columns..<min(all, (row + 1) * LampRows.columns), id: \.self) {
            Lamp(kind: kind(of: $0), across: across)
          }
        }
      }
    }
  }

  private var rows: Int { (all + LampRows.columns - 1) / LampRows.columns }

  private func kind(of index: Int) -> Lamp.Kind {
    if index < lit { return isFresh && index == lit - 1 ? .fresh : .lit }
    return isWaiting && index == lit ? .waiting : .unlit
  }
}

/** A whole number in dots, as the phone's Today has its score (src/today/dot-numerals.ts). */
struct DotFigures: View {
  let value: Int
  /** From the middle of one dot to the next. */
  let pitch: Double
  @Look private var look

  var body: some View {
    let ink = look.full
    Canvas { drawing, _ in
      for (index, digit) in digits.enumerated() {
        for (row, dots) in digit.enumerated() {
          for (column, dot) in dots.enumerated() where dot == "#" {
            let x = Double(index * DotFigures.step + column) * pitch
            let box = CGRect(x: x, y: Double(row) * pitch, width: pitch, height: pitch)
            drawing.fill(Path(ellipseIn: box.insetBy(dx: pitch * 0.07, dy: pitch * 0.07)), with: .color(ink))
          }
        }
      }
    }
    .frame(width: DotFigures.width(of: value, pitch: pitch), height: Double(DotGlyph.rows) * pitch)
  }

  private var digits: [[String]] { DotFigures.digits(of: value).map { DotGlyph.digits[$0] } }
  /** A digit's columns and the empty one after it. */
  private static let step = DotGlyph.columns + 1

  private static func digits(of value: Int) -> [Int] {
    String(max(0, value)).compactMap(\.wholeNumberValue)
  }

  static func width(of value: Int, pitch: Double) -> Double {
    Double(digits(of: value).count * step - 1) * pitch
  }
}
