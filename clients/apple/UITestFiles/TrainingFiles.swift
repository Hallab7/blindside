import Foundation
import SwiftUI

// A separate simulator fixture app makes a generated clip available through the system Files picker.
@main
struct TrainingFiles: App {
    init() {
        let docs = FileManager.default.urls(for: .documentDirectory, in: .userDomainMask)[0]
        let target = docs.appendingPathComponent("Sunday training.mp4")
        guard !FileManager.default.fileExists(atPath: target.path) else { return }
        if let source = Bundle.main.url(forResource: "training-pass", withExtension: "mp4") {
            try? FileManager.default.copyItem(at: source, to: target)
        }
    }
    var body: some Scene {
        WindowGroup { Text("Sunday training.mp4") }
    }
}
