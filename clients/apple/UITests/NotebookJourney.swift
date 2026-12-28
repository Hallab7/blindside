import XCTest

final class NotebookJourney: XCTestCase {
    func testCreateRecoverAndReopen() throws {
        continueAfterFailure = false
        let app = XCUIApplication()
        app.launch()
        let address = "apple-" + UUID().uuidString.lowercased() + "@example.test"
        let email = app.textFields["Email address"]
        XCTAssertTrue(email.waitForExistence(timeout: 20))
        email.tap()
        email.typeText(address)
        app.buttons["Get sign-in code"].tap()
        let codeField = app.textFields["Sign-in code"]
        XCTAssertTrue(codeField.waitForExistence(timeout: 25))

        // The verification runner reads only its own synthetic message through a loopback test mailbox.
        let keyURL = try XCTUnwrap(Bundle(for: Self.self).url(forResource: "VerificationKey", withExtension: "txt"))
        let key = try String(contentsOf: keyURL, encoding: .utf8).trimmingCharacters(in: .whitespacesAndNewlines)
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
        let title = "Sunday fixture " + String(UUID().uuidString.prefix(6))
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
    }
}
