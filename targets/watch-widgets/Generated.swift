// Generated from src/watch/look and src/today/dot-numerals.ts.
// Never edited by hand: run `npx tsx scripts/generate-watch-theme.ts`.
// scripts/__tests__/watch-theme.test.ts fails when it is stale.

import SwiftUI

enum FaceNames {
  static let appGroup = "group.com.automatos.fourteen.watch"
  static let noteKey = "note"
  static let noteVersion = 1
  static let weekKind = "FourteenWatchWeek"
  static let startKind = "FourteenWatchStart"
  static let startLink = URL(string: "fourteen-watch://workout")!
}

enum FaceWords {
  static let weekName = "Your week"
  static let weekDescription = "Your week’s score, with a lamp for each."
  static let startName = "Start a workout"
  static let startDescription = "Opens your workouts."
  static func ofLamps(lamps: Int) -> String {
    "of \(lamps)"
  }
  static func scoreSaid(score: Int, lamps: Int) -> String {
    "\(score) of \(lamps) this week."
  }
  static let openApp = "Open Fourteen"
}

enum FaceInk {
  static let ground = Color(.sRGB, red: 0.0000, green: 0.0000, blue: 0.0000, opacity: 1)
  static let full = Color(.sRGB, red: 1.0000, green: 1.0000, blue: 1.0000, opacity: 1)
  static let quiet = Color(.sRGB, red: 0.6588, green: 0.6588, blue: 0.6824, opacity: 1)
  static let unlitLine = Color(.sRGB, red: 0.4667, green: 0.4667, blue: 0.4941, opacity: 1)
  static let downFull = Color(.sRGB, red: 0.6392, green: 0.6392, blue: 0.6627, opacity: 1)
  static let downQuiet = Color(.sRGB, red: 0.5020, green: 0.5020, blue: 0.5294, opacity: 1)
  static let downLine = Color(.sRGB, red: 0.3843, green: 0.3843, blue: 0.4118, opacity: 1)
}

struct FacePaint: Equatable {
  let accent: Color
  let lampTop: Color
  let accentDown: Color
  let crown: Color

  static let ordinary = of(look: "night-match")

  static func of(look: String) -> FacePaint {
    switch look {
    case "night-match":
      return FacePaint(
        accent: Color(.sRGB, red: 1.0000, green: 0.4157, blue: 0.1686, opacity: 1),
        lampTop: Color(.sRGB, red: 1.0000, green: 0.5922, blue: 0.4196, opacity: 1),
        accentDown: Color(.sRGB, red: 0.6196, green: 0.2588, blue: 0.1059, opacity: 1),
        crown: Color(.sRGB, red: 1.0000, green: 0.7843, blue: 0.2392, opacity: 1)
      )
    case "racing-green":
      return FacePaint(
        accent: Color(.sRGB, red: 1.0000, green: 0.4784, blue: 0.2000, opacity: 1),
        lampTop: Color(.sRGB, red: 1.0000, green: 0.6353, blue: 0.4392, opacity: 1),
        accentDown: Color(.sRGB, red: 0.6196, green: 0.2980, blue: 0.1255, opacity: 1),
        crown: Color(.sRGB, red: 1.0000, green: 0.7961, blue: 0.2784, opacity: 1)
      )
    case "late-licence":
      return FacePaint(
        accent: Color(.sRGB, red: 1.0000, green: 0.4353, blue: 0.2353, opacity: 1),
        lampTop: Color(.sRGB, red: 1.0000, green: 0.6039, blue: 0.4667, opacity: 1),
        accentDown: Color(.sRGB, red: 0.6196, green: 0.2706, blue: 0.1451, opacity: 1),
        crown: Color(.sRGB, red: 1.0000, green: 0.7882, blue: 0.2902, opacity: 1)
      )
    case "classic":
      return FacePaint(
        accent: Color(.sRGB, red: 1.0000, green: 0.3725, blue: 0.1216, opacity: 1),
        lampTop: Color(.sRGB, red: 1.0000, green: 0.5608, blue: 0.3843, opacity: 1),
        accentDown: Color(.sRGB, red: 0.6196, green: 0.2314, blue: 0.0745, opacity: 1),
        crown: Color(.sRGB, red: 1.0000, green: 0.3725, blue: 0.1216, opacity: 1)
      )
    default:
      return ordinary
    }
  }
}

enum FaceDotGlyph {
  static let columns = 5
  static let rows = 7
  static let digits = [
    [".###.", "#...#", "#...#", "#...#", "#...#", "#...#", ".###."],
    ["..#..", ".##..", "..#..", "..#..", "..#..", "..#..", ".###."],
    [".###.", "#...#", "....#", "...#.", "..#..", ".#...", "#####"],
    ["#####", "...#.", "..#..", "...#.", "....#", "#...#", ".###."],
    ["...#.", "..##.", ".#.#.", "#..#.", "#####", "...#.", "...#."],
    ["#####", "#....", "####.", "....#", "....#", "#...#", ".###."],
    ["..##.", ".#...", "#....", "####.", "#...#", "#...#", ".###."],
    ["#####", "....#", "...#.", "..#..", ".#...", ".#...", ".#..."],
    [".###.", "#...#", "#...#", ".###.", "#...#", "#...#", ".###."],
    [".###.", "#...#", "#...#", ".####", "....#", "...#.", ".##.."],
  ]
}
