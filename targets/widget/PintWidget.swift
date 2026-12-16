// "Pint button" (US-308): one tap opens the app at Today with the pint sheet open
// (fourteen://pint). It carries nothing and sends nothing; nothing is sent until the person
// chooses on the sheet. Drawn in the person's look when the app has left a note, else the default.

import SwiftUI
import WidgetKit

struct PintWidgetView: View {
  let entry: NoteEntry
  @Environment(\.colorScheme) private var scheme

  var body: some View {
    let paint = Paint.of(look: entry.note?.look ?? Generated.defaultLook, dark: scheme == .dark)
    VStack(alignment: .leading, spacing: 4) {
      Text(Copy.pintName).font(.caption.weight(.semibold)).foregroundStyle(paint.muted)
      Spacer(minLength: 0)
      Text(Copy.pintLabel)
        .font(.headline)
        .foregroundStyle(paint.text)
        .lineLimit(3)
        .minimumScaleFactor(0.7)
        .widgetAccentable()
    }
    .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .leading)
    .dynamicTypeSize(...DynamicTypeSize.xxxLarge)
    .accessibilityElement(children: .ignore)
    .accessibilityLabel(Copy.pintA11y)
    .accessibilityAddTraits(.isButton)
    .containerBackground(paint.ground, for: .widget)
    .widgetURL(Generated.pintLink)
  }
}

struct PintWidget: Widget {
  var body: some WidgetConfiguration {
    StaticConfiguration(kind: Generated.pintKind, provider: NoteProvider()) { entry in
      PintWidgetView(entry: entry)
    }
    .configurationDisplayName(Copy.pintName)
    .description(Copy.pintDescription)
    .supportedFamilies([.systemSmall])
  }
}
