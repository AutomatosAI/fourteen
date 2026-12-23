// The checks on a message's texts and numbers, the same as the iPhone's (src/watch/messages-bodies.ts
// and src/lib/typed-names.ts). Characters are counted as Unicode scalars, as the server counts them.

import Foundation

extension Link {
  static func isMoment(_ moment: Moment) -> Bool { (0...momentMost).contains(moment) }
  static func isTurn(_ turn: Int) -> Bool { (1...turnMost).contains(turn) }
  static func isStepPlace(_ place: Int) -> Bool { (0...movesMost * 2).contains(place) }

  /** An id or a mark: 16 to 40 letters, digits, "_" and "-". */
  static func isRef(_ text: String) -> Bool { isPlain(text, 16...40) }
  static func isGroupId(_ text: String) -> Bool { isPlain(text, 1...64) }
  static func areRefs(_ ids: [String], most: Int) -> Bool {
    ids.count <= most && ids.allSatisfy(isRef) && Set(ids).count == ids.count
  }

  /** Counted as the iPhone counts it (zod's max is UTF-16 units); nil for a workout nobody saved. */
  static func isItemId(_ id: String?) -> Bool {
    id.map { (1...200).contains($0.utf16.count) } ?? true
  }

  /** "2027-02-01". */
  static func isDay(_ text: String) -> Bool {
    let bytes = Array(text.utf8)
    return bytes.count == 10
      && bytes.enumerated().allSatisfy { at, byte in
        at == 4 || at == 7 ? byte == UInt8(ascii: "-") : isDigit(byte)
      }
  }

  static func isLook(_ text: String) -> Bool {
    let bytes = Array(text.utf8)
    return (1...40).contains(bytes.count) && isSmallLetter(bytes[0])
      && bytes.allSatisfy { isSmallLetter($0) || $0 == UInt8(ascii: "-") }
  }

  /** One line of up to `most` characters that shows as something. */
  static func isLine(_ text: String, most: Int) -> Bool {
    (1...most).contains(text.unicodeScalars.count) && isShownLine(text)
  }

  /** One letter with its marks: never a name, however short. */
  static func isInitial(_ text: String) -> Bool {
    let scalars = Array(text.unicodeScalars)
    guard let first = scalars.first, scalars.count <= 4, !isMark(first) else { return false }
    return scalars.dropFirst().allSatisfy(isMark) && isShownLine(text)
  }

  /** No control character or line break, and none of the marks that turn text round. */
  static func isOneLine(_ text: String) -> Bool {
    text.unicodeScalars.allSatisfy { scalar in
      switch scalar.properties.generalCategory {
      case .control, .lineSeparator, .paragraphSeparator: return false
      default: return !(0x202A...0x202E).contains(scalar.value) && !(0x2066...0x2069).contains(scalar.value)
      }
    }
  }

  /** One line, no more than three marks piled on a letter, and something a person can see. */
  private static func isShownLine(_ text: String) -> Bool {
    let scalars = Array(text.unicodeScalars)
    let piled = scalars.indices.contains { at in
      at + 4 <= scalars.count && scalars[at..<at + 4].allSatisfy(isMark)
    }
    return isOneLine(text) && !piled && scalars.contains(where: isSeen)
  }

  private static func isMark(_ scalar: Unicode.Scalar) -> Bool {
    switch scalar.properties.generalCategory {
    case .nonspacingMark, .spacingMark, .enclosingMark: return true
    default: return false
    }
  }

  private static func isSeen(_ scalar: Unicode.Scalar) -> Bool {
    let properties = scalar.properties
    return !properties.isDefaultIgnorableCodePoint && !properties.isWhitespace
      && properties.generalCategory != .format
  }

  private static func isPlain(_ text: String, _ long: ClosedRange<Int>) -> Bool {
    let bytes = Array(text.utf8)
    return long.contains(bytes.count)
      && bytes.allSatisfy {
        isSmallLetter($0) || isDigit($0) || (UInt8(ascii: "A")...UInt8(ascii: "Z")).contains($0)
          || $0 == UInt8(ascii: "_") || $0 == UInt8(ascii: "-")
      }
  }

  private static func isDigit(_ byte: UInt8) -> Bool {
    (UInt8(ascii: "0")...UInt8(ascii: "9")).contains(byte)
  }

  private static func isSmallLetter(_ byte: UInt8) -> Bool {
    (UInt8(ascii: "a")...UInt8(ascii: "z")).contains(byte)
  }
}
