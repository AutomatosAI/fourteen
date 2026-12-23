// The one screen there is until the watch's own are drawn: the app's name on the black ground every
// watch screen has, and one plain line of what the watch would show, read from where the screens will
// read it (Link/WatchHolder.swift).

import SwiftUI

struct HomeScreen: View {
  @Environment(WatchHolder.self) private var watch

  var body: some View {
    VStack {
      Text(AppName.text)
        .font(.title2)
      Text(line(for: watch.showing(at: watch.now)))
        .font(.footnote)
        .multilineTextAlignment(.center)
    }
    .frame(maxWidth: .infinity, maxHeight: .infinity)
  }

  private func line(for showing: Showing) -> String {
    switch showing {
    case .openIPhone: return Words.openIPhone.plain
    case .pages(let pages): return pages.group.name
    case .workout(let screen): return screen.player.workout.title
    }
  }
}
