import XCTest

/// Uses the app like a person would, on the example profile, and keeps a screenshot of every screen.
final class TourTests: XCTestCase {
    private let app = XCUIApplication()

    override func setUp() {
        // Carry on after a miss, so one run shows as many screens as possible.
        continueAfterFailure = true
        app.launchArguments = ["-demo"]
        app.launch()
    }

    func testTour() {
        XCTAssertTrue(app.staticTexts["Overview"].firstMatch.waitForExistence(timeout: 20))
        shot("01-overview")
        app.swipeUp()
        shot("02-overview-more")

        tab("Income")
        shot("03-income")
        tap(app.staticTexts["A.O. Studio"].firstMatch)
        shot("04-business")
        tap(app.staticTexts["Lumen Foods"].firstMatch)
        shot("05-payout")

        tab("Expenses")
        shot("06-expenses")
        tap(app.navigationBars.buttons.matching(NSPredicate(format: "label IN {'Add', 'plus'}")).firstMatch)
        let amount = app.textFields.element(boundBy: 0)
        XCTAssertTrue(amount.waitForExistence(timeout: 5))
        amount.typeText("25000")
        let what = app.textFields.element(boundBy: 1)
        tap(what)
        what.typeText("Office chair")
        shot("07-new-expense")
        tap(app.buttons["Save"].firstMatch)
        XCTAssertTrue(app.staticTexts["Office chair"].firstMatch.waitForExistence(timeout: 5), "the saved expense is listed")
        shot("08-expense-saved")

        tab("Reliefs")
        shot("09-reliefs")
        tab("Reports")
        XCTAssertTrue(app.staticTexts["Income after costs"].firstMatch.exists)
        shot("10-reports")

        tab("Overview")
        tap(app.navigationBars.buttons["AO"].firstMatch)
        shot("11-settings")
        tap(app.buttons["Lock now"].firstMatch)
        XCTAssertTrue(app.staticTexts["Enter your passcode"].waitForExistence(timeout: 5))
        shot("12-lock")
        passcode("111111")
        XCTAssertTrue(app.staticTexts["That passcode isn't right."].waitForExistence(timeout: 10), "a wrong passcode is refused")
        shot("13-wrong-passcode")
        passcode("246810")
        XCTAssertTrue(app.tabBars.buttons["Overview"].waitForExistence(timeout: 10), "the right passcode unlocks")
    }

    func testDarkMode() {
        XCUIDevice.shared.appearance = .dark
        defer { XCUIDevice.shared.appearance = .light }
        app.terminate()
        app.launch()
        XCTAssertTrue(app.staticTexts["Overview"].firstMatch.waitForExistence(timeout: 20))
        shot("14-overview-dark")
        XCTAssertLessThan(brightness(), 0.4, "the screen is dark")
    }

    /// The screen's average brightness, 0 to 1.
    private func brightness() -> Double {
        var pixel: UInt8 = 255
        guard let image = XCUIScreen.main.screenshot().image.cgImage,
              let c = CGContext(data: &pixel, width: 1, height: 1, bitsPerComponent: 8, bytesPerRow: 1,
                                space: CGColorSpaceCreateDeviceGray(), bitmapInfo: CGImageAlphaInfo.none.rawValue) else { return 1 }
        c.interpolationQuality = .high
        c.draw(image, in: CGRect(x: 0, y: 0, width: 1, height: 1))
        return Double(pixel) / 255
    }

    private func tab(_ name: String) {
        tap(app.tabBars.buttons[name].firstMatch)
    }

    private func tap(_ e: XCUIElement, line: UInt = #line) {
        guard e.waitForExistence(timeout: 5) else { return XCTFail("missing: \(e)", line: line) }
        e.tap()
    }

    private func passcode(_ digits: String) {
        for d in digits { tap(app.buttons.matching(NSPredicate(format: "label BEGINSWITH %@", String(d))).firstMatch) }
    }

    private func shot(_ name: String) {
        Thread.sleep(forTimeInterval: 0.8)  // let animations finish
        let a = XCTAttachment(screenshot: XCUIScreen.main.screenshot())
        a.name = name
        a.lifetime = .keepAlways
        add(a)
    }
}
