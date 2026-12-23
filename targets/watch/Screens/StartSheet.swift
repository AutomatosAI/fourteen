// What Start asks first (PRD-009 US-908), each in its turn and each waited for: that another of Fourteen's
// is running, and then, the first time, Apple Health. Closing it at any point starts nothing.

import SwiftUI

struct StartSheet: View {
  let id: String
  @Environment(WatchHolder.self) private var watch
  @Environment(Front.self) private var front
  /** That this ends the one that is running was said, and answered with Start. */
  @State private var isAgreed = false

  var body: some View {
    if isInPlace && !isAgreed {
      AskScreen(
        question: Words.anotherRunning, answers: .beside,
        yes: Key(words: Words.start) {
          isAgreed = true
          if !isHealthDue { begin(after: nil) }
        }, no: Key(words: Words.notNow) { front.close(.start(id)) })
    } else if isHealthDue {
      HealthScreen { begin(after: $0) }
    } else {
      WholeScreen { EmptyView() }
    }
  }

  private var isInPlace: Bool {
    if case .inPlaceOf? = watch.startAsks.first { return true }
    return false
  }

  private var isHealthDue: Bool { watch.startAsks.contains(.health) }

  /** Refused, the workout still runs, and it is said once what that means. */
  private func begin(after answer: HealthLeave?) {
    guard watch.start(id) else {
      front.sheet = .said(Words.notHere)
      return
    }
    if answer == .refused { front.sheet = .said(Words.healthRefused) }
    front.close(.start(id))
  }
}

/** The app's own words about Apple Health, and then the system's page, where the answer is given. */
struct HealthScreen: View {
  let answered: (HealthLeave) -> Void
  @Environment(WatchHolder.self) private var watch
  @State private var isAsking = false
  @Look private var look

  private static let said = [
    Words.healthSaves, Words.healthHeart, Words.healthOnlyOne, Words.healthNext,
  ]

  var body: some View {
    ListScreen(title: "", margin: look.size.at(12, 20), gap: look.size.at(8, 10)) {
      Text(Words.healthTitle)
        .font(look.font(19, 23, .bold))
        .foregroundStyle(look.full)
        .accessibilityAddTraits(.isHeader)
      ForEach(HealthScreen.said, id: \.self) {
        Text($0).font(look.font(16, 19, .medium)).foregroundStyle(look.quiet)
      }
      Button(Words.healthContinue, action: ask)
        .buttonStyle(KeyStyle(kind: .main))
        .frame(height: look.size.at(46, 54))
        .disabled(isAsking)
    }
  }

  private func ask() {
    isAsking = true
    Task {
      answered(await watch.session.ask())
      isAsking = false
    }
  }
}
