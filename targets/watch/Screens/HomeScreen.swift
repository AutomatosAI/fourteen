// The one screen of the empty watch app: its name, on the black ground every watch screen has.

import SwiftUI

struct HomeScreen: View {
  var body: some View {
    Text(AppName.text)
      .font(.title2)
      .frame(maxWidth: .infinity, maxHeight: .infinity)
  }
}
