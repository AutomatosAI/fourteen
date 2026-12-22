// swift-tools-version:5.9
// The watch's logic, with nothing of Apple's screens in it, so `swift test` runs it on Linux
// (.github/workflows/native-compile.yml). The watch app does not link this package: it compiles
// Sources/ into itself (plugins/with-watch-app.js), and leaves this file and Tests/ out.

import PackageDescription

let package = Package(
  name: "FourteenCore",
  platforms: [.watchOS(.v10), .macOS(.v14)],
  products: [.library(name: "FourteenCore", targets: ["FourteenCore"])],
  targets: [
    .target(name: "FourteenCore"),
    .testTarget(name: "FourteenCoreTests", dependencies: ["FourteenCore"]),
  ]
)
