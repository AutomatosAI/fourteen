// The watch app's entry (PRD-009 part F). The link is opened here at every start, whatever started the
// app, and reads what waits from the iPhone before anything of a person's is drawn.

import SwiftUI

@main
struct FourteenWatchApp: App {
  /** The app's one delegate: what else needs one goes into it. */
  @WKApplicationDelegateAdaptor(WorkoutAppDelegate.self) private var appDelegate
  @Environment(\.scenePhase) private var phase
  private let watch = WatchHolder.shared

  init() { WatchHolder.shared.start() }

  var body: some Scene {
    WindowGroup {
      #if PICTURES
        PictureScreen()
      #else
        RootScreen().environment(watch)
      #endif
    }
    .onChange(of: phase) { if phase == .active { watch.front() } }
    .takesWhatIsWaiting(for: watch.link)
  }
}
