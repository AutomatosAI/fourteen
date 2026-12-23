// The link as this watch has it: Apple's session, one file for what is kept, the App Group for the
// watch face, and the log. Everything with Apple's name on it but the session itself is here.
//
// What is kept is a file and not the shared defaults: it is written whole or not at all, it is locked
// until the watch has been unlocked once, and no backup takes it, so nobody's answers or mark come back
// on another watch. The face can read only what is left for it.

import Foundation
import SwiftUI
import WidgetKit
import os

extension LinkTools {
  static var onWatch: LinkTools {
    let log = Logger(subsystem: "com.automatos.fourteen.watchkitapp", category: "link")
    return LinkTools(
      // the one way the workout's own clock reads it too: a step's end is never read as just before it
      now: { Moment(date: Date()) },
      zone: { .current },
      newId: { UUID().uuidString.lowercased() },
      later: { wait, work in
        Task { @MainActor in
          try? await Task.sleep(for: .milliseconds(wait))
          work()
        }
      },
      log: { kind in log.notice("not carried: \(kind?.rawValue ?? "unknown", privacy: .public)") })
  }
}

extension LinkDesk {
  static func onWatch() -> LinkDesk {
    LinkDesk(
      port: LinkPort(wire: WatchSession(), tools: .onWatch), store: FileShelf(), face: FaceShelf())
  }
}

/** What the watch keeps, in the app's own folder. */
@MainActor
final class FileShelf: LinkShelf {
  private let file = URL.applicationSupportDirectory.appending(path: "wrist.json")

  func read() -> String? { try? String(contentsOf: file, encoding: .utf8) }

  func write(_ text: String?) -> Bool {
    do {
      guard let text else { return try remove() }
      try FileManager.default.createDirectory(
        at: file.deletingLastPathComponent(), withIntermediateDirectories: true)
      try Data(text.utf8).write(
        to: file, options: [.atomic, .completeFileProtectionUntilFirstUserAuthentication])
      var kept = file
      var values = URLResourceValues()
      values.isExcludedFromBackup = true
      try kept.setResourceValues(values)
      return true
    } catch {
      return false
    }
  }

  private func remove() throws -> Bool {
    guard FileManager.default.fileExists(atPath: file.path) else { return true }
    try FileManager.default.removeItem(at: file)
    return true
  }
}

/** What the watch face may know (US-910), where the face can read it. The face is drawn again each time
    it changes, and when it is taken away. */
@MainActor
final class FaceShelf: LinkShelf {
  nonisolated static let group = "group.com.automatos.fourteen.watch"
  nonisolated static let key = "note"

  private let shared = UserDefaults(suiteName: FaceShelf.group)

  func read() -> String? { shared?.string(forKey: FaceShelf.key) }

  func write(_ text: String?) -> Bool {
    guard let shared else { return text == nil }
    if let text {
      shared.set(text, forKey: FaceShelf.key)
    } else {
      shared.removeObject(forKey: FaceShelf.key)
    }
    WidgetCenter.shared.reloadAllTimelines()
    return true
  }
}

extension Scene {
  /** The system wakes the app when something has come from the iPhone and it is not open. Without this a
      sign-out would leave the person's week on the watch face until the app was opened. */
  func takesWhatIsWaiting<State: LinkState>(for desk: LinkDesk<State>) -> some Scene {
    backgroundTask(.watchConnectivity) { await desk.takeWhatIsWaiting() }
  }
}
