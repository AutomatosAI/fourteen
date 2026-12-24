// The watch's side of the messages, over the examples the iPhone's tests read
// (src/watch/__tests__/messages.test.ts): every message read and written the same, every one that must
// be refused refused for the reason given, and the same answer to what is done with one it could read.

import XCTest

@testable import FourteenCore

final class MessagesTests: XCTestCase {
  private func message(_ text: String, from side: LinkSide) throws -> LinkMessage {
    guard case .message(let message) = LinkMessage.read(text, from: side) else {
      throw Contract.Missing(name: text)
    }
    return message
  }

  private func dropped(_ text: String, from side: LinkSide) -> LinkDrop? {
    guard case .dropped(let drop) = LinkMessage.read(text, from: side) else { return nil }
    return drop
  }

  func testEveryMessageIsReadAndWrittenTheSame() throws {
    let examples = try Contract.messages().examples
    XCTAssertGreaterThan(examples.count, 20)
    for example in examples {
      let side = try Contract.side(example.from)
      let read = LinkMessage.read(try example.message.written(), from: side)
      guard case .message(let message) = read else {
        XCTFail("\(example.name): \(read)")
        continue
      }
      let text = message.text(from: side)
      XCTAssertEqual(text.flatMap(JSONTree.init(text:)), example.message, example.name)
    }
  }

  func testWhatMustBeRefusedIs() throws {
    let refused = try Contract.refused()
    XCTAssertGreaterThan(refused.messages.count, 30)
    for each in refused.messages {
      let text = try each.message.written() + String(repeating: " ", count: each.pad ?? 0)
      let drop = dropped(text, from: try Contract.side(each.from))
      XCTAssertEqual(drop?.why.rawValue, each.why, each.name)
      XCTAssertEqual(drop?.kind?.rawValue ?? "unknown", each.kind, each.name)
    }
    for each in refused.texts {
      let drop = dropped(each.text, from: try Contract.side(each.from))
      XCTAssertEqual(drop?.why.rawValue, each.why, each.name)
      XCTAssertEqual(drop?.kind?.rawValue ?? "unknown", each.kind, each.name)
    }
  }

  func testAClearIsObeyedWhateverItsVersion() throws {
    for each in try Contract.rules().clears {
      let read = try message(try each.message.written(), from: .phone)
      XCTAssertEqual(read.body, .clear, each.name)
      XCTAssertEqual(read.mark, each.mark, each.name)
    }
  }

  func testNothingIsWrittenThatTheIPhoneWouldDrop() {
    let id = "a1b2c3d4e5f6a7b8"
    let act = { (step: Int?) in
      LinkMessage(
        id: id, mark: id, at: 1, body: .act(ActBody(run: id, action: .done, step: step)))
    }
    XCTAssertNil(act(nil).text(from: .watch))
    XCTAssertNotNil(act(3).text(from: .watch))
    let dry = LinkBody.dry(DryBody(day: "2027-02-01", answer: .dry))
    XCTAssertNotNil(LinkMessage(id: id, mark: id, at: 1, body: dry).text(from: .watch))
    XCTAssertNil(LinkMessage(id: id, mark: id, at: 1, body: dry).text(from: .phone))
    XCTAssertNil(LinkMessage(id: id, mark: nil, at: 1, body: dry).text(from: .watch))
  }

  func testWhatIsDoneWithAMessage() throws {
    let examples = try Contract.messages()
    for each in try Contract.rules().admissions {
      let (text, side) = try examples.text(each.of)
      let admission = try message(text, from: side).admission(each.holding.holding)
      XCTAssertEqual(admission.rawValue, each.admission, each.name)
    }
  }

  func testANoteItCouldNotReadStillSaysWhoIsHere() throws {
    for each in try Contract.rules().strangers {
      let drop = try XCTUnwrap(dropped(try each.message.written(), from: .phone), each.name)
      XCTAssertEqual(drop.saysSomeoneElse(than: each.holding.holding), each.clears, each.name)
    }
  }

  func testWhichStateStands() throws {
    let other = ["held": "got", "got": "held", "same": "same"]
    for each in try Contract.rules().claims {
      let stands = Claim.standing(held: each.held.claim, got: each.got.claim).rawValue
      XCTAssertEqual(stands, each.stands, each.name)
      let turned = Claim.standing(held: each.got.claim, got: each.held.claim).rawValue
      XCTAssertEqual(turned, other[each.stands], each.name)
    }
  }

  func testAnAskThatCameTooLate() throws {
    for each in try Contract.rules().late {
      XCTAssertEqual(Link.isLate(at: each.at, now: each.now), each.late, each.name)
    }
  }

  func testTheFiguresAreTheContracts() throws {
    let rules = try Contract.rules()
    XCTAssertEqual(Link.version, rules.version)
    XCTAssertEqual(Link.key, rules.key)
    XCTAssertEqual(Link.textMost, rules.limits.textMost)
    XCTAssertEqual(Link.packMost, rules.limits.packMost)
    XCTAssertEqual(Link.askLateMs, rules.limits.askLateMs)
    XCTAssertEqual(Link.askWaitMs, rules.limits.askWaitMs)
    XCTAssertEqual(Link.factsMost, rules.limits.factsMost)
    XCTAssertEqual(Link.handledMost, rules.limits.handledMost)
    XCTAssertEqual(Link.quietDaysMost, rules.limits.quietDaysMost)
    XCTAssertEqual(Set(rules.kinds.keys), Set(LinkKind.allCases.map(\.rawValue)))
    for kind in LinkKind.allCases {
      let rule = try XCTUnwrap(rules.kinds[kind.rawValue])
      XCTAssertEqual(kind.senders.map(\.rawValue), rule.from, kind.rawValue)
      XCTAssertEqual(kind.carrier.rawValue, rule.carrier, kind.rawValue)
      XCTAssertEqual(kind.most, rule.most, kind.rawValue)
    }
  }

  func testThePackIsTextsUnderOneKey() {
    XCTAssertEqual(Link.unpack(Link.pack(["a", "b"])), ["a", "b"])
    XCTAssertEqual(Link.unpack(["fourteen": ["a"], "id": "another"]), ["a"])
    XCTAssertEqual(Link.unpack([:]), [])
    XCTAssertEqual(Link.unpack(["fourteen": "a"]), [])
    XCTAssertEqual(Link.unpack(Link.pack(["a", "b", "c", "d"])), [])
  }

  // A watch before Series 9 has a 32-bit Int: a moment in one stops the app.
  func testAMomentIsNeverAnInt() {
    XCTAssertEqual(Moment.bitWidth, 64)
    XCTAssertGreaterThan(Link.momentMost, Moment(Int32.max))
  }
}
