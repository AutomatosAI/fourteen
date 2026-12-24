// The face's drawings (PRD-009 US-910), every place from one view (watch standard W6.4): the score, and
// the lamps wherever they fit. A lit lamp is solid and one that is not is hollow, so a face that paints
// everything in one colour loses nothing. With the wrist down it is dimmed, and still the same count.

import SwiftUI
import WidgetKit

struct WeekFace: View {
  let shows: FaceShows
  @Environment(\.widgetFamily) private var family

  var body: some View { WeekDrawing(shows: shows, family: family) }
}

struct WeekDrawing: View {
  let shows: FaceShows
  let family: WidgetFamily
  @Environment(\.isLuminanceReduced) private var isDown

  var body: some View {
    Group {
      switch shows {
      case .openTheApp: asksToOpen
      case .week(let lit, let all, let look):
        week(FaceLamps(lit: lit, all: all, paint: FacePaint.of(look: look), isDown: isDown))
      }
    }
    .accessibilityElement(children: .ignore)
    .accessibilityLabel(spoken)
  }

  private var spoken: String {
    guard case .week(let lit, let all, _) = shows else { return FaceWords.openApp }
    return FaceWords.scoreSaid(score: lit, lamps: all)
  }

  @ViewBuilder
  private func week(_ lamps: FaceLamps) -> some View {
    switch family {
    case .accessoryInline: Text(verbatim: "\(lamps.lit) \(FaceWords.ofLamps(lamps: lamps.all))")
    case .accessoryCorner:
      number(lamps.lit, 21).widgetLabel { lamps.typed }
    case .accessoryRectangular: LargeWeek(lamps: lamps)
    default:
      ZStack {
        lamps.ring
        number(lamps.lit, 18)
      }
    }
  }

  private func number(_ value: Int, _ size: Double) -> some View {
    Text(String(value))
      .font(.system(size: size, weight: .heavy))
      .monospacedDigit()
      .foregroundStyle(isDown ? FaceInk.downFull : FaceInk.full)
      .minimumScaleFactor(0.7)
  }

  @ViewBuilder
  private var asksToOpen: some View {
    switch family {
    case .accessoryInline: Text(FaceWords.openApp)
    case .accessoryRectangular:
      Text(FaceWords.openApp)
        .font(.headline)
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .leading)
    case .accessoryCorner:
      Image(systemName: "iphone").font(.title2).widgetLabel { Text(FaceWords.openApp) }
    default: Image(systemName: "iphone").font(.title2)
    }
  }
}

/** The number in dots, and two rows of lamps under it. */
private struct LargeWeek: View {
  let lamps: FaceLamps

  var body: some View {
    GeometryReader { space in
      let unit = min(space.size.width / 162, space.size.height / 69)
      VStack(alignment: .leading, spacing: 9 * unit) {
        HStack(alignment: .lastTextBaseline, spacing: 6 * unit) {
          FaceDots(value: lamps.lit, pitch: 4.1 * unit)
            .alignmentGuide(.lastTextBaseline) { $0[.bottom] }
          Text(FaceWords.ofLamps(lamps: lamps.all))
            .font(.system(size: 17 * unit, weight: .bold))
            .foregroundStyle(lamps.isDown ? FaceInk.downQuiet : FaceInk.quiet)
        }
        lamps.rows(across: 12.2 * unit, apart: 16 * unit)
      }
      .padding(.leading, 7 * unit)
      .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .leading)
    }
  }
}

private struct FaceDots: View {
  let value: Int
  let pitch: Double
  @Environment(\.isLuminanceReduced) private var isDown

  var body: some View {
    let digits = String(value).compactMap(\.wholeNumberValue).map { FaceDotGlyph.digits[$0] }
    let step = FaceDotGlyph.columns + 1
    HStack(alignment: .top, spacing: 0) {
      ForEach(Array(digits.enumerated()), id: \.offset) { index, rows in
        VStack(spacing: 0) {
          ForEach(Array(rows.enumerated()), id: \.offset) { _, dots in
            HStack(spacing: 0) {
              ForEach(Array(dots.enumerated()), id: \.offset) { _, dot in
                Circle()
                  .fill(dot == "#" ? (isDown ? FaceInk.downFull : FaceInk.full) : Color.clear)
                  .padding(pitch * 0.07)
                  .frame(width: pitch, height: pitch)
              }
            }
          }
        }
        .frame(width: pitch * Double(index == digits.count - 1 ? step - 1 : step), alignment: .leading)
      }
    }
  }
}
