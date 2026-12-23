// "Start a workout" (PRD-009 US-910): one sign, which opens the app at its workouts and starts nothing.

import SwiftUI
import WidgetKit

struct StartFace: View {
  @Environment(\.widgetFamily) private var family

  var body: some View {
    Group {
      switch family {
      case .accessoryInline: Label(FaceWords.startName, systemImage: StartFace.sign)
      case .accessoryCorner: sign.widgetLabel { Text(FaceWords.startName) }
      default:
        ZStack {
          AccessoryWidgetBackground()
          sign
        }
      }
    }
    .accessibilityElement(children: .ignore)
    .accessibilityLabel(FaceWords.startName)
  }

  private static let sign = "figure.strengthtraining.traditional"
  private var sign: some View {
    Image(systemName: StartFace.sign).font(.title2).widgetAccentable()
  }
}
