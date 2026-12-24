// Today (PRD-009 US-907): the week's score in dots, its lamps, and how many have trained. The two things
// there are to do are under it, one turn of the Crown away: "Dry today?" while it is not answered, and the
// pint button. With the wrist down the question and what waits for it are not there.

import SwiftUI

struct TodayPage: View {
  let pages: WristPages
  @Environment(Front.self) private var front
  @Look private var look

  var body: some View {
    if let figures = pages.figures {
      WholeScreen {
        ScrollView {
          VStack(spacing: look.size.at(6, 8)) {
            TodayFigures(figures: figures)
              .frame(width: look.size.width, height: look.size.height - look.size.at(18, 24))
              .contentShape(Rectangle())
              .onTapGesture { if figures.askDry != nil { front.show(.dry) } }
            if !look.isDown { keys(figures) }
          }
          .padding(.bottom, look.size.at(20, 28))
        }
        .contentMargins(.all, 0, for: .scrollContent)
        .ignoresSafeArea()
        .atFootInPictures()
        TitleBar(title: Words.today, height: TitleBar.height(on: look.size))
      }
    } else {
      FactScreen(said: Words.openIPhone)
    }
  }

  @ViewBuilder
  private func keys(_ figures: WristPages.Figures) -> some View {
    Group {
      if figures.askDry != nil {
        Button(Words.dryAsk) { front.show(.dry) }.buttonStyle(KeyStyle(kind: .main))
      }
      Button(Words.pintButton) { front.show(.pint) }
        .buttonStyle(KeyStyle(kind: .second, words: (15, 18), lines: 2))
    }
    .frame(width: look.size.width - look.size.at(16, 21), height: keyHeight)
  }

  private var keyHeight: Double {
    look.size.between(look.size.at(46, 54), look.size.at(62, 72))
  }
}

/** The score, the lamps and who has trained, as they stand on the first screen of Today. */
struct TodayFigures: View {
  let figures: WristPages.Figures
  /** In a sheet with the wrist down, where the key that closes it stands over them. */
  var isUnderKey = false
  @Look private var look

  var body: some View {
    ZStack(alignment: .topLeading) {
      if let week = figures.week { score(week) } else { noWeek }
      trained
        .font(look.font(13, 14.5, .bold))
        .foregroundStyle(look.quiet)
        .multilineTextAlignment(.center)
        .fixedSize(horizontal: false, vertical: true)
        .frame(width: look.size.width - look.size.at(12, 24))
        .offset(x: look.size.at(6, 12), y: lampsEnd + look.size.at(10, 9))
    }
    .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
    .accessibilityElement(children: .ignore)
    .accessibilityLabel(spoken)
  }

  @ViewBuilder
  private func score(_ week: NoteBody.Week) -> some View {
    let left = look.size.at(14, 27)
    HStack(alignment: .lastTextBaseline, spacing: look.size.at(5, 7)) {
      DotFigures(value: week.score, pitch: pitch)
        .alignmentGuide(.lastTextBaseline) { $0[.bottom] }
      Text(Words.ofLamps(lamps: week.outOf))
        .font(look.font(17, 19, .bold))
        .foregroundStyle(look.quiet)
        .fixedSize()
    }
    .offset(x: left, y: dotsTop)
    LampRows(
      lit: week.score, all: week.outOf, isWaiting: figures.askDry != nil && !look.isDown,
      across: look.size.at(14.8, 16.8), apart: apart
    )
    .offset(x: left + look.size.at(1, 1.5), y: lampsTop)
  }

  private var noWeek: some View {
    Text(Words.noWeek)
      .font(look.font(19, 23, .bold))
      .foregroundStyle(look.full)
      .frame(width: look.size.width - 2 * look.size.margin, alignment: .leading)
      .offset(x: look.size.margin, y: look.size.at(70, 90))
  }

  @ViewBuilder
  private var trained: some View {
    if figures.trainedToday > 0 {
      SaidText(said: Words.trained(figures.trainedToday))
    } else {
      Text(Words.trainedNone)
    }
  }

  // Larger words take their room from the dots, which stay by far the largest thing there is.
  private var pitch: Double { look.size.between(look.size.at(7.6, 8.8), look.size.at(6.4, 7.4)) }
  private var apart: Double { look.size.at(19.4, 22.1) }
  private var dotsTop: Double {
    look.size.at(34, 46) + (isUnderKey ? look.size.at(9, 11) : 0)
  }
  private var lampsTop: Double {
    dotsTop + pitch * Double(DotGlyph.rows) + look.size.at(12.4, 16.6)
  }
  private var lampsEnd: Double { lampsTop + 2 * apart - (apart - look.size.at(14.8, 16.8)) }

  private var spoken: String {
    let score = figures.week.map { Words.scoreSaid(score: $0.score, lamps: $0.outOf) }
    let trained =
      figures.trainedToday > 0 ? Words.trained(figures.trainedToday).plain : Words.trainedNone
    return "\(score ?? Words.noWeek) \(trained)"
  }
}
