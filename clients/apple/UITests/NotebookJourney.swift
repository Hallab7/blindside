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
        func entry(_ prefix: String) -> XCUIElement {
            app.descendants(matching:.any).matching(NSPredicate(format:"label BEGINSWITH[c] %@",prefix)).firstMatch
        }
        let file = entry("Sunday training")
        if !file.waitForExistence(timeout: 3) {
            if !entry("Training files").exists && !entry(location).exists {
                let browse = app.buttons["Browse"]
                if browse.exists { browse.tap() }
                else if app.tabBars.buttons["Browse"].exists { app.tabBars.buttons["Browse"].tap() }
            }
            if !entry("Training files").exists && entry(location).waitForExistence(timeout: 5) { entry(location).tap() }
            if entry("Training files").waitForExistence(timeout: 8) { entry("Training files").tap() }
        }
        let available = app.buttons.allElementsBoundByIndex.map(\.label).filter {
            !$0.contains("@") && $0.count < 55
        }
        XCTAssertTrue(file.waitForExistence(timeout: 10), "Files picker buttons: " + available.joined(separator: ", "))
        file.tap()
        if app.buttons["Open"].waitForExistence(timeout: 2) { app.buttons["Open"].tap() }
    }
}
