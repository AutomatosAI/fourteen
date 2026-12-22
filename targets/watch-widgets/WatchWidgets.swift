// The watch face's extension (PRD-009 US-910), empty: one place that says the app's name and reads
// nothing. WidgetKit needs at least one widget to be an extension at all.

import SwiftUI
import WidgetKit

@main
struct WatchWidgets: WidgetBundle {
  var body: some Widget {
    NameWidget()
  }
}

struct NameEntry: TimelineEntry {
  let date: Date
}

struct NameProvider: TimelineProvider {
  func placeholder(in context: Context) -> NameEntry { NameEntry(date: .now) }

  func getSnapshot(in context: Context, completion: @escaping (NameEntry) -> Void) {
    completion(NameEntry(date: .now))
  }

  func getTimeline(in context: Context, completion: @escaping (Timeline<NameEntry>) -> Void) {
    completion(Timeline(entries: [NameEntry(date: .now)], policy: .never))
  }
}

struct NameWidget: Widget {
  var body: some WidgetConfiguration {
    StaticConfiguration(kind: "FourteenName", provider: NameProvider()) { _ in
      Text("Fourteen")
        .minimumScaleFactor(0.5)
        .containerBackground(.clear, for: .widget)
    }
    .configurationDisplayName("Fourteen")
    .supportedFamilies([.accessoryRectangular, .accessoryInline])
  }
}
