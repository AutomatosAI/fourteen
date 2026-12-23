// How a message's JSON is read as strictly here as zod reads it on the iPhone: a field that may be null
// is always there, and a field nobody named is a reason to refuse (Messages.swift compares what came
// with what it would write).

import Foundation

/** What a message may hold: read and written as JSON, with limits of its own. */
protocol LinkContent: Codable, Equatable {
  var fits: Bool { get }
}

/** A field that may be null. It is written as null, and refused when it is not there at all. */
@propertyWrapper
struct Nullable<Value: Codable & Equatable>: Codable, Equatable {
  var wrappedValue: Value?

  init(wrappedValue: Value?) {
    self.wrappedValue = wrappedValue
  }

  init(from decoder: Decoder) throws {
    let container = try decoder.singleValueContainer()
    wrappedValue = container.decodeNil() ? nil : try container.decode(Value.self)
  }

  func encode(to encoder: Encoder) throws {
    var container = encoder.singleValueContainer()
    if let value = wrappedValue {
      try container.encode(value)
    } else {
      try container.encodeNil()
    }
  }
}

/** Any JSON, to compare two texts by what they say and not by how it is written. */
enum JSONTree: Decodable, Equatable {
  case null
  case bool(Bool)
  case number(Double)
  case text(String)
  case list([JSONTree])
  case object([String: JSONTree])

  init?(text: String) {
    guard let tree = try? JSONDecoder().decode(JSONTree.self, from: Data(text.utf8)) else {
      return nil
    }
    self = tree
  }

  init(from decoder: Decoder) throws {
    let container = try decoder.singleValueContainer()
    if container.decodeNil() {
      self = .null
    } else if let value = try? container.decode(Bool.self) {
      self = .bool(value)
    } else if let value = try? container.decode(Double.self) {
      self = .number(value)
    } else if let value = try? container.decode(String.self) {
      self = .text(value)
    } else if let value = try? container.decode([JSONTree].self) {
      self = .list(value)
    } else {
      self = .object(try container.decode([String: JSONTree].self))
    }
  }

  var text: String? {
    if case .text(let value) = self { return value }
    return nil
  }

  var moment: Moment? {
    guard case .number(let value) = self, let moment = Moment(exactly: value) else { return nil }
    return Link.isMoment(moment) ? moment : nil
  }
}
