// "Your week" (US-308): small shows the score, who has trained today and when it was read; medium
// adds the sessions, the crown and the group's two bars. One tap opens the app at Today. The
// colours are the person's look, light or dark with the phone (Generated.swift); in the tinted
// and clear home screens of iOS 18 the score takes the accent and the rest follows the system.
// The words grow with the phone's text size up to a limit and shrink before they are cut; the
// whole widget is one VoiceOver element with one line.

import SwiftUI
import WidgetKit

private let largestText = DynamicTypeSize.xxxLarge

struct WeekWidgetView: View {
  let entry: NoteEntry
  @Environment(\.colorScheme) private var scheme
  @Environment(\.widgetFamily) private var family

  private var paint: WidgetPaint {
    Paint.of(look: entry.note?.look ?? Generated.defaultLook, dark: scheme == .dark)
  }

  var body: some View {
    Group {
      if let lines = WeekLines.of(entry.note, at: entry.date) {
        week(lines)
      } else {
        openApp
      }
    }
    .dynamicTypeSize(...largestText)
    .containerBackground(paint.ground, for: .widget)
    .widgetURL(Generated.weekLink)
  }

  private var openApp: some View {
    VStack(alignment: .leading, spacing: 4) {
      Text(Copy.weekName).font(.caption.weight(.semibold)).foregroundStyle(paint.muted)
      Spacer(minLength: 0)
      Text(Copy.openApp).font(.headline).foregroundStyle(paint.text).widgetAccentable()
    }
    .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .leading)
    .accessibilityElement(children: .ignore)
    .accessibilityLabel(Copy.openA11y)
  }

  private func line(_ text: String, _ font: Font, _ colour: Color) -> some View {
    Text(text).font(font).foregroundStyle(colour).lineLimit(1).minimumScaleFactor(0.7)
  }

  private func week(_ lines: WeekLines) -> some View {
    HStack(alignment: .top, spacing: 12) {
      VStack(alignment: .leading, spacing: 2) {
        line(lines.group, .caption.weight(.semibold), paint.muted)
        if let score = lines.score {
          line(score, .title.weight(.bold), paint.text).widgetAccentable()
        } else {
          line(Copy.noWeek, .headline, paint.text)
        }
        if family != .systemSmall, let sessions = lines.sessions {
          line(sessions, .subheadline, paint.text)
        }
        line(lines.trained, .subheadline, paint.text)
        Spacer(minLength: 0)
        line(lines.asOf, .caption2, paint.muted)
      }
      if family != .systemSmall {
        VStack(alignment: .leading, spacing: 6) {
          if let crown = lines.crown { line(crown, .subheadline, paint.text) }
          bar(lines.sessionsBar, paint.session)
          bar(lines.dryDaysBar, paint.dry)
        }
      }
    }
    .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
    .accessibilityElement(children: .ignore)
    .accessibilityLabel(lines.a11y)
  }

  private func bar(_ bar: (label: String, value: String, share: Double), _ lit: Color) -> some View {
    VStack(alignment: .leading, spacing: 2) {
      line("\(bar.label)  \(bar.value)", .caption, paint.muted)
      GeometryReader { space in
        ZStack(alignment: .leading) {
          Capsule().fill(paint.track)
          Capsule().fill(lit).frame(width: space.size.width * bar.share).widgetAccentable()
        }
      }
      .frame(height: 6)
    }
  }
}

struct WeekWidget: Widget {
  var body: some WidgetConfiguration {
    StaticConfiguration(kind: Generated.weekKind, provider: NoteProvider()) { entry in
      WeekWidgetView(entry: entry)
    }
    .configurationDisplayName(Copy.weekName)
    .description(Copy.weekDescription)
    .supportedFamilies([.systemSmall, .systemMedium])
  }
}
