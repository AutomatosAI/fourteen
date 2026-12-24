// The watch face's extension (PRD-009 US-910): "Your week" and "Start a workout", for the places a face
// has and the Smart Stack.

import SwiftUI
import WidgetKit

@main
struct FaceBundle: WidgetBundle {
  var body: some Widget {
    WeekWidget()
    StartWidget()
  }
}

struct WeekWidget: Widget {
  var body: some WidgetConfiguration {
    StaticConfiguration(kind: FaceNames.weekKind, provider: WeekProvider()) { entry in
      WeekFace(shows: entry.shows).containerBackground(FaceInk.ground, for: .widget)
    }
    .configurationDisplayName(FaceWords.weekName)
    .description(FaceWords.weekDescription)
    .supportedFamilies([
      .accessoryCircular, .accessoryCorner, .accessoryInline, .accessoryRectangular,
    ])
  }
}

struct StartWidget: Widget {
  var body: some WidgetConfiguration {
    StaticConfiguration(kind: FaceNames.startKind, provider: StartProvider()) { _ in
      StartFace()
        .widgetURL(FaceNames.startLink)
        .containerBackground(FaceInk.ground, for: .widget)
    }
    .configurationDisplayName(FaceWords.startName)
    .description(FaceWords.startDescription)
    .supportedFamilies([.accessoryCircular, .accessoryCorner, .accessoryInline])
  }
}
