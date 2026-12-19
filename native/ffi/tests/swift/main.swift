// Runs the generated Swift bindings against the real core.
// See tests/swift/run.sh.
import Foundation

let dir = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString)
try FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
let vault = try Vault.open(path: dir.appendingPathComponent("t.db").path)
let session = try vault.createProfile(name: "Ada Obi", currency: "NGN", passcode: "246810")
try session.seedDemo()

let t = try session.summary(taxYear: 2026).tax
print("tax due      \(formatAmount(minor: t.taxDue, currency: "NGN"))")
print("still to pay \(formatAmount(minor: t.balance, currency: "NGN"))")
precondition(t.taxDue == 140_856_000 && t.balance == 79_616_004)

let studio = try session.sources().first { $0.kind == .freelance }!
_ = try session.saveExpense(e: Expense(id: 0, sourceId: studio.id, date: "2026-12-18", description: "Figma seat", vendor: nil, amount: 3_650_000, category: "software", payoutId: nil))
print("costs now    \(formatAmount(minor: try session.summary(taxYear: 2026).totalCosts, currency: "NGN"))")

do {
    _ = try vault.unlock(profileId: session.profile().id, passcode: "000000")
    fatalError("wrong passcode was accepted")
} catch CoreError.WrongPasscode(let message) {
    print("wrong passcode refused: \(message)")
}
print("Swift bindings OK")
