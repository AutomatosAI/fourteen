// The contract's examples (src/watch/contract), the same files the iPhone's tests read, found from
// where this file is.

import Foundation

@testable import FourteenCore

enum Contract {
  struct Examples: Decodable {
    struct Example: Decodable {
      let name: String
      let from: String
      let message: JSONTree
    }

    let examples: [Example]

    func text(_ name: String) throws -> (text: String, from: LinkSide) {
      guard let found = examples.first(where: { $0.name == name }) else {
        throw Missing(name: name)
      }
      return (try found.message.written(), try side(found.from))
    }
  }

  struct Refused: Decodable {
    struct Message: Decodable {
      let name: String
      let from: String
      let message: JSONTree
      let why: String
      let kind: String
      let pad: Int?
    }

    struct Text: Decodable {
      let name: String
      let from: String
      let text: String
      let why: String
      let kind: String
    }

    let messages: [Message]
    let texts: [Text]
  }

  struct Rules: Decodable {
    struct Limits: Decodable {
      let textMost: Int
      let packMost: Int
      let askLateMs: Moment
      let askWaitMs: Moment
      let factsMost: Int
      let handledMost: Int
      let quietDaysMost: Int
    }

    struct Rule: Decodable {
      let from: [String]
      let carrier: String
      let most: Int
    }

    struct Held: Decodable {
      let mark: String?
      let seen: [String]

      var holding: Holding { Holding(mark: mark, seen: seen) }
    }

    struct Admitted: Decodable {
      let name: String
      let of: String
      let holding: Held
      let admission: String
    }

    struct Clear: Decodable {
      let name: String
      let message: JSONTree
      let mark: String?
    }

    struct Stranger: Decodable {
      let name: String
      let message: JSONTree
      let holding: Held
      let clears: Bool
    }

    struct Told: Decodable {
      let run: String
      let turn: Int
      let rev: Int
      let startedAt: Moment
      let over: Bool

      var claim: Claim {
        Claim(run: run, turn: turn, rev: rev, startedAt: startedAt, isOver: over)
      }
    }

    struct Claims: Decodable {
      let name: String
      let held: Told
      let got: Told
      let stands: String
    }

    struct Late: Decodable {
      let name: String
      let at: Moment
      let now: Moment
      let late: Bool
    }

    let version: Int
    let key: String
    let limits: Limits
    let kinds: [String: Rule]
    let admissions: [Admitted]
    let clears: [Clear]
    let strangers: [Stranger]
    let claims: [Claims]
    let late: [Late]
  }

  struct Missing: Error {
    let name: String
  }

  static func messages() throws -> Examples { try file("messages.json") }
  static func refused() throws -> Refused { try file("refused.json") }
  static func rules() throws -> Rules { try file("rules.json") }

  static func side(_ name: String) throws -> LinkSide {
    guard let side = LinkSide(rawValue: name) else { throw Missing(name: name) }
    return side
  }

  /** targets/watch/Core/Tests/FourteenCoreTests/Contract.swift is six folders down from the top. */
  static func file<Shape: Decodable>(_ name: String, in folder: String = "contract") throws -> Shape {
    let top = (0..<6).reduce(URL(fileURLWithPath: #filePath)) { url, _ in
      url.deletingLastPathComponent()
    }
    let url = top.appendingPathComponent("src/watch/\(folder)").appendingPathComponent(name)
    return try JSONDecoder().decode(Shape.self, from: Data(contentsOf: url))
  }
}

/** Only the tests write a tree: the app writes messages. */
extension JSONTree: Encodable {
  public func encode(to encoder: Encoder) throws {
    var container = encoder.singleValueContainer()
    switch self {
    case .null: try container.encodeNil()
    case .bool(let value): try container.encode(value)
    case .number(let value):
      if let whole = Int64(exactly: value) {
        try container.encode(whole)
      } else {
        try container.encode(value)
      }
    case .text(let value): try container.encode(value)
    case .list(let value): try container.encode(value)
    case .object(let value): try container.encode(value)
    }
  }

  func written() throws -> String {
    String(decoding: try JSONEncoder().encode(self), as: UTF8.self)
  }
}
