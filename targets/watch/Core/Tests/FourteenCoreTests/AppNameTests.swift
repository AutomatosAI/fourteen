import XCTest

@testable import FourteenCore

final class AppNameTests: XCTestCase {
  func testTheNameIsFourteen() {
    XCTAssertEqual(AppName.text, "Fourteen")
  }
}
