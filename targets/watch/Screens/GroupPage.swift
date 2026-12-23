// The group's table (PRD-009 US-907): place, initial and score, whose the crown is, and which is you. There
// is nothing to do here. A group's name is not shown with the wrist down.

import SwiftUI

struct GroupPage: View {
  let pages: WristPages
  @Look private var look

  var body: some View {
    if let figures = pages.figures {
      ListScreen(title: title, margin: look.size.margin, gap: 0) {
        if figures.table.isEmpty {
          Text(Words.noTable)
            .font(look.font(17, 20, .bold))
            .foregroundStyle(look.quiet)
            .padding(.top, look.size.at(20, 28))
        }
        ForEach(Array(figures.table.enumerated()), id: \.offset) { _, row in TableRow(row: row) }
      }
    } else {
      FactScreen(said: Words.openIPhone)
    }
  }

  private var title: String { look.isDown ? Words.group : pages.group.name }
}

private struct TableRow: View {
  let row: NoteBody.TableRow
  @Look private var look

  var body: some View {
    HStack(spacing: 0) {
      Text(String(row.place))
        .font(look.font(15, 17, .bold))
        .foregroundStyle(look.quiet)
        .frame(width: look.size.at(22, 26), alignment: .center)
      Initial(text: row.initial, isYou: row.you, across: look.size.at(26, 31))
        .padding(.leading, look.size.at(5, 7))
      Text(String(row.score))
        .font(.system(size: scorePoints, weight: .heavy))
        .monospacedDigit()
        .foregroundStyle(look.full)
        .fixedSize()
        .frame(minWidth: look.size.at(28, 33), alignment: .leading)
        .padding(.leading, look.size.at(12, 14))
      if row.crown {
        Image(systemName: "crown.fill")
          .font(look.font(15, 18, .bold))
          .foregroundStyle(look.isDown ? look.quiet : look.paint.crown)
          .padding(.leading, look.size.at(6, 8))
      }
      if row.you {
        Text(Words.you)
          .font(look.font(13, 15, .bold))
          .foregroundStyle(look.quiet)
          .minimumScaleFactor(0.7)
          .padding(.leading, look.size.at(6, 8))
      }
    }
    .lineLimit(1)
    .frame(height: look.size.at(32, 40))
    .accessibilityElement(children: .ignore)
    .accessibilityLabel(spoken)
  }

  /** The largest there is in the row already, so it grows by less, and the word beside it has its room. */
  private var scorePoints: Double {
    look.size.between(look.size.at(22, 26), look.size.at(27, 31))
  }

  private var spoken: String {
    let place = Words.placeSaid(
      place: row.place, initial: row.you ? Words.you : row.initial, score: row.score)
    return row.crown ? "\(place), \(Words.crownSaid)" : place
  }
}

/** A person, by the first letter of their name and no more. */
struct Initial: View {
  let text: String
  var isYou = false
  let across: Double
  @Look private var look

  var body: some View {
    Text(text)
      .font(.system(size: across * 0.54, weight: .bold))
      .foregroundStyle(ink)
      .frame(width: across, height: across)
      .background(Circle().fill(ground))
      .overlay(Circle().strokeBorder(look.isDown ? Ink.downLine : Color.clear, lineWidth: 1.2))
  }

  private var ink: Color {
    if look.isDown { return look.full }
    return isYou ? Ink.onAccent : Ink.full
  }

  private var ground: Color {
    if look.isDown { return Ink.ground }
    return isYou ? Ink.full : Ink.secondButton
  }
}
