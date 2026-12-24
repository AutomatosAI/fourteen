// What every drawing on the wrist asks first (watch standard W2, W3, W6.1): the watch's size with the
// person's own size of words, the look's colours, and whether the wrist is down. `@Look var look` in a
// view reads the three, and nothing is drawn with a colour or a measure from anywhere else.

import SwiftUI
import WatchKit

@propertyWrapper
struct Look: DynamicProperty {
  @Environment(\.wristSize) private var size
  @Environment(\.watchPaint) private var paint
  @Environment(\.isLuminanceReduced) private var isDown

  var wrappedValue: LookNow { LookNow(size: size, paint: paint, isDown: isWristDown) }

  private var isWristDown: Bool {
    #if PICTURES
      return isDown || MadeUpWrist.isDown
    #else
      return isDown
    #endif
  }
}

struct LookNow {
  let size: WristSize
  let paint: WatchPaint
  let isDown: Bool

  var full: Color { isDown ? Ink.downFull : Ink.full }
  var quiet: Color { isDown ? Ink.downQuiet : Ink.quiet }
  var accent: Color { isDown ? paint.accentDown : paint.accent }

  /** The system's own face, SF Compact, at a size as drawn at 40 and at 49 mm. */
  func font(_ small: Double, _ large: Double, _ weight: Font.Weight) -> Font {
    .system(size: size.words(small, large), weight: weight)
  }
}

private struct WristSizeKey: EnvironmentKey {
  static let defaultValue = WristSize(width: WristSize.smallWidth, height: 197)
}

private struct WatchPaintKey: EnvironmentKey {
  static let defaultValue = WatchPaint.ordinary
}

extension EnvironmentValues {
  var wristSize: WristSize {
    get { self[WristSizeKey.self] }
    set { self[WristSizeKey.self] = newValue }
  }

  var watchPaint: WatchPaint {
    get { self[WatchPaintKey.self] }
    set { self[WatchPaintKey.self] = newValue }
  }
}

/** Reads the watch and the person's size of words, once, for everything inside. */
struct WithLook<Content: View>: View {
  let paint: WatchPaint
  @ViewBuilder let content: () -> Content
  @ScaledMetric(relativeTo: .body) private var words = 100.0

  /** Up to this is what a watch comes with: the larger ones start one step up. */
  private static var usualMost: Double { 107 }

  private var grown: Double {
    #if PICTURES
      if MadeUpWrist.isLarge { return WristSize.growsMost }
    #endif
    return words <= WithLook.usualMost ? 1 : words / 100
  }

  var body: some View {
    let screen = WKInterfaceDevice.current().screenBounds
    content()
      .environment(
        \.wristSize, WristSize(width: screen.width, height: screen.height, grown: grown)
      )
      .environment(\.watchPaint, paint)
  }
}

/** The whole screen, black, the clock's strip with it. What is inside is placed from the top left. */
struct WholeScreen<Content: View>: View {
  @ViewBuilder let content: () -> Content
  @Look private var look

  var body: some View {
    ZStack(alignment: .topLeading) {
      Ink.ground
      content()
    }
    .frame(width: look.size.width, height: look.size.height)
    .ignoresSafeArea()
  }
}

/** How wide a text is in the system's face, for what is worked out before it is drawn. */
enum Measured {
  static func width(
    _ text: String, _ size: Double, _ weight: UIFont.Weight, tracking: Double = 0
  ) -> Double {
    let font = UIFont.systemFont(ofSize: size, weight: weight)
    return Double(
      NSAttributedString(string: text, attributes: [.font: font, .kern: tracking]).size().width)
  }
}

extension View {
  /** A view placed by the middle of it. */
  func placed(_ x: Double, _ y: Double) -> some View { position(x: x, y: y) }

  /** For the pictures alone: what is under a screen's first sight of it (Screens/Pictures.swift). */
  @ViewBuilder
  func atFootInPictures() -> some View {
    #if PICTURES
      defaultScrollAnchor(MadeUpWrist.isAtFoot ? .bottom : nil)
    #else
      self
    #endif
  }

  /** Double Tap does this, on a watch that has it (watch standard W4.3). */
  @ViewBuilder
  func handsFree() -> some View {
    if #available(watchOS 11, *) { handGestureShortcut(.primaryAction) } else { self }
  }
}
