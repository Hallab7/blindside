import XCTest
import UIKit
import Vision

final class NotebookJourney: XCTestCase {
    func testCreateRecoverAndReopen() throws {
        continueAfterFailure = false
        let app = XCUIApplication()
        app.launch()
        let keyURL = try XCTUnwrap(Bundle(for: Self.self).url(forResource: "VerificationKey", withExtension: "txt"))
        let key = try String(contentsOf: keyURL, encoding: .utf8).trimmingCharacters(in: .whitespacesAndNewlines)
        let address = "apple-" + String(key.prefix(36)) + "@example.test"
        let email = app.textFields["Email address"]
        XCTAssertTrue(email.waitForExistence(timeout: 20))
        email.tap()
        email.typeText(address)
        app.buttons["Get sign-in code"].tap()
        let codeField = app.textFields["Sign-in code"]
        XCTAssertTrue(codeField.waitForExistence(timeout: 25))

        // The verification runner reads only its own synthetic message through a loopback test mailbox.
        let url = try XCTUnwrap(URL(string: "http://127.0.0.1:4312/code/" + address))
        var request = URLRequest(url: url)
        request.setValue("Bearer " + key, forHTTPHeaderField: "Authorization")
        let ready = expectation(description: "Verification message delivered")
        var received: String?
        URLSession.shared.dataTask(with: request) { data, response, _ in
            if (response as? HTTPURLResponse)?.statusCode == 200, let data {
                received = String(data: data, encoding: .utf8)
            }
            ready.fulfill()
        }.resume()
        wait(for: [ready], timeout: 15)
        codeField.tap()
        codeField.typeText(try XCTUnwrap(received))
        app.buttons["Open my sessions"].tap()
        let isPad = UIDevice.current.userInterfaceIdiom == .pad
        let title = isPad ? "Thursday practice" : "Sunday match"
        let field = app.textFields["Session title"]
        XCTAssertTrue(field.waitForExistence(timeout: 20))
        field.tap()
        field.typeText(title)
        app.buttons["Create session"].tap()
        XCTAssertTrue(app.staticTexts["Private session"].exists || app.buttons["Import from Files"].waitForExistence(timeout: 25))
        app.terminate()
        app.launch()
        XCTAssertTrue(app.buttons[title].waitForExistence(timeout: 25))
        app.buttons[title].tap()
        XCTAssertTrue(app.buttons["Import from Files"].waitForExistence(timeout: 15))
        app.buttons["Check camera access"].tap()
        let system = XCUIApplication(bundleIdentifier: "com.apple.springboard")
        let denial = system.alerts.buttons.matching(NSPredicate(format: "label BEGINSWITH[c] %@", "Don")).firstMatch
        if denial.waitForExistence(timeout: 4) { denial.tap() }
        XCTAssertTrue(app.staticTexts["You can still import your clip from Files."].waitForExistence(timeout: 15))
        let consent = app.switches.firstMatch
        XCTAssertTrue(consent.exists)
        consent.coordinate(withNormalizedOffset: CGVector(dx: 0.9, dy: 0.5)).tap()
        XCTAssertTrue(app.buttons["Import from Files"].isEnabled)
        app.buttons["Import from Files"].tap()
        try pickTrainingFile(app, location: isPad ? "On My iPad" : "On My iPhone")
        XCTAssertTrue(app.buttons["Open recording 1"].waitForExistence(timeout: 25))
        if isPad {
            // This is the phone's earlier session on the same account and PostgreSQL service.
            app.buttons["Sunday match"].tap()
            XCTAssertTrue(app.staticTexts["Sunday match"].waitForExistence(timeout: 20))
            XCTAssertTrue(app.buttons["Open recording 1"].waitForExistence(timeout: 20))
        }
        app.buttons["Open recording 1"].tap()
        XCTAssertTrue(app.buttons["Mark this moment"].waitForExistence(timeout: 20))
        app.buttons["Mark this moment"].tap()
        XCTAssertTrue(app.staticTexts.matching(NSPredicate(format:"label BEGINSWITH %@", "Review this moment")).firstMatch.waitForExistence(timeout:20))
    }

    private func pickTrainingFile(_ app: XCUIApplication, location: String) throws {
        let screenshotURL = FileManager.default.temporaryDirectory.appendingPathComponent("picker-screen.png")
        var lastTap = Date.distantPast
        var selectedMovie = false
        var interactions: [String] = []
        var attemptedImport = false
        var lastLabels: [String] = []
        let deadline = Date().addingTimeInterval(90)
        while Date() < deadline {
            let screen = XCUIScreen.main.screenshot()
            try screen.pngRepresentation.write(to: screenshotURL, options: .atomic)
            let recognition = VNRecognizeTextRequest()
            recognition.recognitionLevel = .accurate
            try VNImageRequestHandler(data: screen.pngRepresentation, options: [:]).perform([recognition])
            let words = (recognition.results ?? []).compactMap { observation -> (String, CGRect)? in
                guard let candidate = observation.topCandidates(1).first else { return nil }
                return (candidate.string, observation.boundingBox)
            }
            lastLabels = words.map { $0.0 }.filter { !$0.contains("@") }
            func tapVisible(_ prefix: String, inBody: Bool = false, thumbnail: Bool = false) -> Bool {
                guard let match = words.first(where: {
                    $0.0.lowercased().hasPrefix(prefix.lowercased()) && (!inBody || (0.12...0.81).contains($0.1.midY))
                }) else { return false }
                let box = match.1
                let y = 1 - box.midY - (thumbnail ? 2.8 * box.height : 0)
                let display = XCUIApplication(bundleIdentifier: "com.apple.springboard")
                display.coordinate(withNormalizedOffset: CGVector(dx: box.midX, dy: y)).tap()
                interactions.append(prefix)
                return true
            }
            if app.buttons["Open recording 1"].exists { return }
            if selectedMovie && lastLabels.contains("Open") && tapVisible("Open") { continue }
            // The system picker may render in a separate process. Read its visible controls even when
            // the hosting application exposes only the notebook underneath to accessibility queries.
            let notebookIsVisible = lastLabels.contains("Check camera access")
            if notebookIsVisible && !attemptedImport && !selectedMovie {
                attemptedImport = true
                _ = tapVisible("Import from Files")
            } else if !notebookIsVisible && Date().timeIntervalSince(lastTap) > 4 {
                if tapVisible("Drill", inBody: true, thumbnail: true) {
                    selectedMovie = true
                    lastTap = Date()
                    continue
                }
                // A location can appear both in the toolbar and as a folder tile. Choose only
                // a content tile so the test cannot navigate back out through the toolbar.
                if tapVisible("Blindside", inBody: true) ||
                    tapVisible(location, inBody: true) {
                    lastTap = Date()
                }
            }
            RunLoop.current.run(until: Date().addingTimeInterval(1))
        }
        XCTFail("Import remained incomplete. Taps: " + interactions.joined(separator: ", ") +
            ". Visible labels: " + lastLabels.joined(separator: ", "))
    }
}
