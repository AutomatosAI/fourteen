// The Activity template (watch standard W2.1): what it is, the count, the largest thing there is, and the
// time left as an arc. A move is a disc of the accent that rises from the foot, a rest is black with a
// ring, so the two are told apart before a word is read. ActivityPlan (Core) says where everything is.

import SwiftUI

struct ActivityScreen: View {
  struct Shown {
    let kind: ActivityPlan.Kind
    /** What it is, over more lines if it is long. */
    let name: String
    /** A small quiet line under it, and a small one in full ink. */
    var label: String?
    var note: String?
    let count: String
    /** How much of the time is left, 1 to 0. */
    var share: Double?
    /** The clock is held: the disc is out, and only its edge is there. */
    var isHeld = false
    /** The heart rate, when there is one to show. */
    var pulse: Int?
    /** Said under the count where no key is. */
    let after: Said
    var key: Key?
    /** The count and what comes after it, for VoiceOver. */
    let spoken: String
  }

  let shown: Shown
  @Look private var look

  var body: some View {
    let head = Head(shown, on: look.size)
    let plan = layout(under: head)
    WholeScreen {
      ZStack(alignment: .topLeading) {
        ground(plan)
        head.view(look)
        if let pulse = shown.pulse, !look.isDown { pulseView(pulse, at: plan.heart) }
        count(plan)
        if shown.key == nil { after(plan) }
      }
      .accessibilityElement(children: .ignore)
      .accessibilityLabel(spoken)
      .accessibilityAddTraits(.updatesFrequently)
      if let key = shown.key, let box = plan.button { keyView(key, box) }
    }
  }

  /** The disc is there to be filled only while the time runs and the wrist is up. */
  private var isFilled: Bool { shown.kind != .rest && !shown.isHeld && !look.isDown }
  private var ink: Color { isFilled ? Ink.onAccent : look.full }
  private var tracking: Double { -0.03 }

  private var spoken: String {
    let small = [shown.note, shown.label].compactMap { $0 }
    let words = ([shown.name] + small).map { "\($0). " }.joined() + shown.spoken
    guard let pulse = shown.pulse, !look.isDown else { return words }
    return "\(words) \(Words.heartSaid(pulse))."
  }

  private func layout(under head: Head) -> ActivityPlan {
    let count = shown.count
    let foot: ActivityPlan.Foot =
      shown.key == nil ? .words(lines: afterLines) : .button
    return ActivityPlan(
      ActivityPlan.Wanted(kind: shown.kind, foot: foot, wordsEnd: head.end) { size in
        Measured.width(count, size, .heavy, tracking: tracking * size)
      }, on: look.size)
  }
}

// What is drawn, from the back to the front.
extension ActivityScreen {
  @ViewBuilder
  private func ground(_ plan: ActivityPlan) -> some View {
    let middle = look.size.middle
    if let disc = plan.disc {
      Circle()
        .fill(isFilled ? look.paint.accent : Ink.ground)
        .overlay(Circle().strokeBorder(isFilled ? Color.clear : look.accent, lineWidth: 2.5))
        .frame(width: disc.radius * 2, height: disc.radius * 2)
        .placed(middle, disc.middle)
    }
    if let arc = plan.arc, let share = shown.share, !look.isDown {
      let line = StrokeStyle(lineWidth: plan.arcWidth, lineCap: .round)
      TimeArc(arc: arc, middle: middle, inset: look.size.at(6.5, 8), share: 1)
        .stroke(Ink.track, style: line)
      TimeArc(arc: arc, middle: middle, inset: look.size.at(6.5, 8), share: share)
        .stroke(look.paint.accent, style: line)
    }
  }

  private func count(_ plan: ActivityPlan) -> some View {
    Text(shown.count)
      .font(.system(size: plan.count.size, weight: .heavy))
      .monospacedDigit()
      .tracking(tracking * plan.count.size)
      .foregroundStyle(ink)
      .fixedSize()
      .placed(look.size.middle, plan.count.middle)
  }

  private func pulseView(_ pulse: Int, at y: Double) -> some View {
    HStack(spacing: 3) {
      Image(systemName: "heart.fill").imageScale(.small)
      Text(String(pulse)).monospacedDigit()
    }
    .font(.system(size: look.size.at(14, 17), weight: .bold))
    .foregroundStyle(ink)
    .fixedSize()
    .placed(look.size.middle, y)
  }

  private func after(_ plan: ActivityPlan) -> some View {
    SaidText(said: shown.after, ink: isFilled ? ink : nil)
      .font(afterFont)
      .multilineTextAlignment(.center)
      .lineLimit(afterMost)
      .frame(width: afterRoom, alignment: .center)
      .offset(x: (look.size.width - afterRoom) / 2, y: plan.words)
  }

  private var afterMost: Int { shown.kind == .rest ? 3 : 2 }
  private var afterRoom: Double { look.size.width - look.size.at(16, 24) }
  private var afterPoints: Double {
    shown.kind == .rest ? look.size.words(15, 19) : look.size.words(17, 21.5)
  }
  private var afterFont: Font { .system(size: afterPoints, weight: .bold) }
  private var afterLines: Int {
    let room = afterRoom - 4
    let broken = NameLines(shown.after.plain, most: afterMost, first: room, rest: room) {
      Measured.width($0, afterPoints, .bold)
    }
    return broken.lines.count
  }

  private func keyView(_ key: Key, _ box: ActivityPlan.Box) -> some View {
    Button(key.words, action: key.act)
      .buttonStyle(KeyStyle(kind: isFilled ? .onDisc : .main))
      .handsFree()
      .frame(width: box.width, height: box.height)
      .placed(look.size.middle, box.top + box.height / 2)
  }
}

/** The arc over the count: it starts at the left, and what is gone goes from the right. */
private struct TimeArc: Shape {
  let arc: ActivityPlan.Disc
  let middle: Double
  let inset: Double
  let share: Double

  func path(in rect: CGRect) -> Path {
    let half = asin(min(1, (middle - inset) / arc.radius))
    let start = -Double.pi / 2 - half
    var path = Path()
    path.addArc(
      center: CGPoint(x: middle, y: arc.middle), radius: arc.radius, startAngle: .radians(start),
      endAngle: .radians(start + 2 * half * min(max(share, 0), 1)), clockwise: false)
    return path
  }
}

/** The words at the top: the name, its first line beside the clock, and the small lines under it. */
private struct Head {
  let lines: [String]
  let label: String?
  let note: String?
  let size: WristSize

  init(_ shown: ActivityScreen.Shown, on size: WristSize) {
    self.size = size
    label = shown.label
    note = shown.note
    let points = size.words(17, 20)
    lines =
      NameLines(
        shown.name, most: NameLines.most(grown: size.grown, isAway: shown.note != nil),
        first: PageTitle.room(on: size), rest: size.width - 2 * size.margin
      ) { Measured.width($0, points, .bold) }.lines
  }

  private var top: Double { PageTitle.top(on: size) + 1 }
  private var line: Double { size.words(18, 21) }
  private var labelLine: Double { size.words(14, 16) }
  private var noteLine: Double { size.words(15, 17) }

  var end: Double {
    top + Double(lines.count) * line + (label == nil ? 0 : labelLine) + (note == nil ? 0 : noteLine)
  }

  func view(_ look: LookNow) -> some View {
    VStack(alignment: .leading, spacing: 0) {
      ForEach(Array(lines.enumerated()), id: \.offset) { _, text in
        Text(text)
          .font(look.font(17, 20, .bold))
          .foregroundStyle(look.full)
          .fixedSize()
          .frame(height: line)
      }
      if let note {
        Text(note).font(look.font(13, 15, .semibold)).foregroundStyle(look.full)
          .lineLimit(1).minimumScaleFactor(0.8).frame(height: noteLine)
      }
      if let label {
        Text(label).font(look.font(12, 14, .semibold)).foregroundStyle(look.quiet)
          .lineLimit(1).frame(height: labelLine)
      }
    }
    .frame(width: size.width - size.margin, alignment: .leading)
    .offset(x: size.margin, y: top)
  }
}
