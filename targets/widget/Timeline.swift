// When the widgets draw (US-308): now, with the note the app left, and again at the next midnight,
// when a note for an earlier day turns to "Open Fourteen". The app asks WidgetKit to draw again
// whenever it leaves or clears the note (src/widgets/shelf.ts), so nothing else is scheduled.

import WidgetKit

struct NoteEntry: TimelineEntry {
  let date: Date
  let note: WidgetNote?
}

struct NoteProvider: TimelineProvider {
  func placeholder(in context: Context) -> NoteEntry {
    NoteEntry(date: Date(), note: WidgetNote.preview)
  }

  func getSnapshot(in context: Context, completion: @escaping (NoteEntry) -> Void) {
    let note = context.isPreview ? WidgetNote.preview : WidgetNote.read()
    completion(NoteEntry(date: Date(), note: note))
  }

  func getTimeline(in context: Context, completion: @escaping (Timeline<NoteEntry>) -> Void) {
    let now = Date()
    let note = WidgetNote.read()
    let entries = [
      NoteEntry(date: now, note: note),
      NoteEntry(date: Days.nextMidnight(after: now), note: note),
    ]
    completion(Timeline(entries: entries, policy: .never))
  }
}
