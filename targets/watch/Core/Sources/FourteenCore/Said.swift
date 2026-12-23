// One sentence in two tones (watch standard W2.2): the quiet words, and the fact in full ink. It is one
// text to whoever listens, and makes sense in one tone. Every one of them is in Words.swift, which a
// script writes. Pure.

struct Said: Equatable {
  struct Part: Equatable {
    let text: String
    let isLoud: Bool

    static func quiet(_ text: String) -> Part { Part(text: text, isLoud: false) }
    static func loud(_ text: String) -> Part { Part(text: text, isLoud: true) }
  }

  let parts: [Part]

  init(_ parts: Part...) { self.parts = parts }

  /** What VoiceOver reads. */
  var plain: String { parts.map(\.text).joined() }
}
