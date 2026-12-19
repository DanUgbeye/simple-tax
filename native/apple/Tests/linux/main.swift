// The iOS app's model layer (everything but the SwiftUI views) against the real core.
// Runs on Linux too: Tests/linux/run.sh
import Foundation

var failures = 0
func check(_ ok: Bool, _ what: String, line: Int = #line) {
    if !ok { failures += 1; print("FAIL line \(line): \(what)") }
}

let dir = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString)
try FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
let model = try AppModel(path: dir.appendingPathComponent("t.db").path)
check(model.profiles.isEmpty && model.session == nil, "starts locked with no profiles")

// First run.
check(await model.createProfile(name: "", passcode: "123456", again: "123456", demo: false) == "Add your name.", "name required")
check(await model.createProfile(name: "Ada", passcode: "123", again: "123", demo: false) == "The passcode is 6 digits.", "6 digits")
check(await model.createProfile(name: "Ada", passcode: "123456", again: "654321", demo: false) == "The two passcodes don't match.", "match")

try model.openDemo()
let s = model.session!
check(model.year == 2026, "opens on the newest year with records (\(model.year))")
let sum = try s.summary(taxYear: model.year)
check(sum.tax.taxDue == 140_856_000 && sum.tax.balance == 79_616_004, "tax matches the Rust engine")

// Lock, wrong passcode, unlock.
model.lock()
check(model.session == nil && model.profiles.count == 1, "lock drops the session")
let wrong = await model.unlock(model.profiles[0], passcode: "000000")
check(wrong == "That passcode isn't right.", "wrong passcode message: \(wrong ?? "nil")")
let ok = await model.unlock(model.profiles[0], passcode: demoPasscode)
check(ok == nil && model.session != nil, "unlocks")
let session = model.session!

// Navigation.
model.select(.income)
model.push(.source(1))
check(model.paths[.income] == [.source(1)], "push onto the open tab")
model.select(.income)
check(model.paths[.income] == [], "tapping the tab pops to its root")

// Expenses list.
let sources = try session.sources()
let payouts = try session.payouts(taxYear: nil)
let expenses = try session.expenses(taxYear: 2026)
let groups = expenseGroups(expenses, sources: sources, payouts: payouts, filter: .all, query: "")
check(groups.map(\.month) == ["September", "August", "March"], "grouped by month, newest first: \(groups.map(\.month))")
check(groups.first?.rows.first?.how == "Studio North", "linked rows name the payout")
check(expenseGroups(expenses, sources: sources, payouts: payouts, filter: .notDeductible, query: "").flatMap(\.rows).map(\.expense.description) == ["Laptop repair (work machine)"], "not deductible = a job's costs")
check(expenseGroups(expenses, sources: sources, payouts: payouts, filter: .all, query: "namecheap").flatMap(\.rows).count == 1, "search finds the vendor")

// New expense: checks, then a real save.
check((try? makeExpense(amount: "", description: "x", vendor: "", date: "2026-12-18", sourceId: 1, payoutId: nil, category: "software")) == nil, "amount required")
let studio = sources.first { $0.kind == .freelance }!
let e = try makeExpense(amount: "36,500", description: "Figma seat", vendor: " ", date: "2026-12-18", sourceId: studio.id, payoutId: nil, category: "software")
check(e.amount == 3_650_000 && e.vendor == nil, "parses ₦36,500 and drops a blank vendor")
let before = model.revision
check(model.write { _ = try $0.saveExpense(e: e) } == nil && model.revision == before + 1, "save bumps the revision")
check(try session.summary(taxYear: 2026).totalCosts == sum.totalCosts + 3_650_000, "costs include the new expense")
check(model.write { _ = try $0.saveExpense(e: Expense(id: 0, sourceId: studio.id, date: "soon", description: "x", vendor: nil, amount: 1, category: "other", payoutId: nil)) } != nil, "core refuses a bad date")

// Formatting.
check(parseAmount("18000.505") == 1_800_051, "rounds half kobo")
check(shortDate("2026-09-20") == "20 Sep" && longDate("2026-01-08") == "8 Jan 2026", "dates")
check(initials("Adaeze Okafor") == "AO", "initials")
check(summaryText(sum, name: "Adaeze Okafor", currency: "NGN").contains("Still to pay        ₦796,160.04"), "share text")
check(formatAmountShort(minor: 900_000_000, currency: "NGN") == "₦9,000,000", "short amounts: \(formatAmountShort(minor: 900_000_000, currency: "NGN"))")

print(failures == 0 ? "iOS model layer OK" : "\(failures) failed")
exit(failures == 0 ? 0 : 1)
