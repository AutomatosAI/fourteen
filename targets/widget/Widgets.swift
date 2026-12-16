// The widget extension's entry (US-308): Fourteen's two home-screen widgets.

import SwiftUI
import WidgetKit

@main
struct FourteenWidgets: WidgetBundle {
  var body: some Widget {
    WeekWidget()
    PintWidget()
  }
}
