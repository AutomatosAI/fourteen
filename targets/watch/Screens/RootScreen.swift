// The whole of the app (PRD-009 US-907, US-908): "Open Fourteen on your iPhone.", the three pages, or the
// workout that is going, as WatchHolder says, in the look picked on the iPhone, and the one sheet over it.
// It is drawn again each minute, for the day's end and whatever else only the clock changes.

import SwiftUI

struct RootScreen: View {
  @Environment(WatchHolder.self) private var watch
  @State var front = Front()

  var body: some View {
    TimelineView(.everyMinute) { time in
      let now = watch.moment(of: time.date)
      let due = front.seen.next(of: watch.toSay(at: now))
      let sheet = shown(front.sheet)
      WithLook(paint: WatchPaint.of(look: watch.look)) {
        showing(watch.showing(at: now))
          .sheet(item: sheet, onDismiss: gone) { sheet in
            WithLook(paint: WatchPaint.of(look: watch.look)) { over(sheet, at: now) }
              .environment(watch)
              .environment(front)
          }
      }
      .onChange(of: due, initial: true) { front.due(due) }
    }
    .task(id: front.isLeaving) { await leave() }
    .environment(front)
    .onOpenURL { if $0.host() == WristPage.workout.rawValue { front.page = .workout } }
  }

  @ViewBuilder
  private func showing(_ showing: Showing) -> some View {
    switch showing {
    case .openIPhone: FactScreen(said: Words.openIPhone)
    case .pages(let pages): PagesScreen(pages: pages)
    case .workout(let screen): WorkoutPages(screen: screen)
    }
  }

  private func shown(_ sheet: WristSheet?) -> Binding<WristSheet?> {
    Binding(get: { sheet }, set: { if $0 == nil { close(sheet) } })
  }

  /** The system's own key, or a swipe. That this watch gave way is the link's to remember. */
  private func close(_ sheet: WristSheet?) {
    guard let sheet else { return }
    front.close(sheet)
    if sheet == .up(.gaveWay) { watch.seenItGaveWay() }
  }

  /** Nothing is over the pages: what has been waiting comes up. */
  private func gone() {
    front.gone()
    front.due(front.seen.next(of: watch.toSay(at: watch.now)))
  }

  /** The system says when a sheet is gone. Should it not, the next one waits this long and no longer. */
  private func leave() async {
    guard front.isLeaving, (try? await Task.sleep(for: .seconds(1))) != nil else { return }
    gone()
  }

  @ViewBuilder
  private func over(_ sheet: WristSheet, at now: Moment) -> some View {
    let pages = under(at: now)
    switch sheet {
    case .dry: DrySheet(figures: pages?.figures)
    case .pint: PintSheet(group: pages?.group.name ?? "", figures: pages?.figures)
    case .start(let id): StartSheet(id: id)
    case .finish: FinishSheet()
    case .said(let said): FactScreen(said: said)
    case .up(.gaveWay): FactScreen(said: Words.gaveWay)
    case .up(.ended(let over)): EndedScreen(over: over)
    case .up(.askHealth): HealthScreen { answer in
      if answer == .refused { front.show(.said(Words.healthRefused)) }
    }
    case .up(.trouble(.anotherApp, _)): FactScreen(said: Words.tookOver)
    case .up(.trouble(.failed, _)): FactScreen(said: Words.noSession)
    }
  }

  /** The pages under a sheet; nil under one that stands over a workout. */
  private func under(at now: Moment) -> WristPages? {
    if case .pages(let pages) = watch.showing(at: now) { return pages }
    return nil
  }
}

/** Today, Workout and Group, turned with the Crown. */
struct PagesScreen: View {
  let pages: WristPages
  @Environment(Front.self) private var front

  var body: some View {
    TabView(selection: Bindable(front).page) {
      TodayPage(pages: pages).tag(WristPage.today)
      WorkoutListPage(workouts: pages.workouts).tag(WristPage.workout)
      GroupPage(pages: pages).tag(WristPage.group)
    }
    .tabViewStyle(.verticalPage)
    .ignoresSafeArea()
  }
}
