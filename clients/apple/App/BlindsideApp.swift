import SwiftUI

@main
struct BlindsideApp: App {
    var body: some Scene {
        WindowGroup {
            NavigationStack {
                VStack(alignment: .leading, spacing: 12) {
                    Text("Your sessions").font(.title2.bold())
                    Text("Sign-in is being prepared for this build.")
                        .foregroundStyle(.secondary)
                }
                .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
                .padding(24)
                .navigationTitle("Blindside")
            }
        }
    }
}
