import XCTest
import UIKit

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
        let springboard = XCUIApplication(bundleIdentifier: "com.apple.springboard")
        let files = XCUIApplication(bundleIdentifier: "com.apple.DocumentsApp")
        var roots = [app, springboard]
        if files.state == .runningForeground { roots.append(files) }
        func entry(_ label: String) -> XCUIElement? {
            let predicate = NSPredicate(format: "label BEGINSWITH[c] %@", label)
            for root in roots {
                let matches = root.descendants(matching: .any).matching(predicate)
                if let element = matches.allElementsBoundByIndex.first(where: { $0.isHittable }) {
                    return element
                }
            }
            return nil
        }

        // The app's Imports folder is visible in Files. The test must choose the actual MP4 in the picker.
        var visited = Set<String>()
        let deadline = Date().addingTimeInterval(70)
        while Date() < deadline {
            if let file = entry("Sunday training") {
                file.tap()
                if app.buttons["Open"].waitForExistence(timeout: 2) { app.buttons["Open"].tap() }
                return
            }
            for label in ["Imports", "Blindside", location, "Browse", "Show Sidebar"] where !visited.contains(label) {
                if let candidate = entry(label), candidate.elementType != .navigationBar &&
                    candidate.elementType != .window && candidate.elementType != .application {
                    // A title on the underlying notebook is also named Blindside.
                    if label == "Blindside" && candidate.elementType == .staticText &&
                        app.buttons["Import from Files"].isHittable { continue }
                    visited.insert(label)
                    candidate.tap()
                    break
                }
            }
            RunLoop.current.run(until: Date().addingTimeInterval(0.5))
        }
        let screenshot = FileManager.default.temporaryDirectory.appendingPathComponent("picker-screen.png")
        try XCUIScreen.main.screenshot().pngRepresentation.write(to: screenshot)
        XCTFail("Files did not expose the generated recording. Captured the picker and visited " +
            visited.sorted().joined(separator: ", "))
    }
}
