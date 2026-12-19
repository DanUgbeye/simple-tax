import Foundation

enum ExpenseFilter: String, CaseIterable, Identifiable {
    case all = "All", linked = "Linked", overheads = "Overheads", notDeductible = "Not deductible"
    var id: String { rawValue }
}

struct ExpenseRow: Identifiable, Equatable {
    let expense: Expense
    let source: String
    /// The payout it's for, "overhead", or "not deductible".
    let how: String
    var id: Int64 { expense.id }
}

struct ExpenseGroup: Identifiable, Equatable {
    let month: String
    var rows: [ExpenseRow]
    var id: String { month }
}

/// The Expenses list: filtered, searched, newest first, grouped by month.
func expenseGroups(_ expenses: [Expense], sources: [Source], payouts: [Payout], filter: ExpenseFilter, query: String) -> [ExpenseGroup] {
    let byId = Dictionary(uniqueKeysWithValues: sources.map { ($0.id, $0) })
    let clients = Dictionary(payouts.map { ($0.id, $0.client) }, uniquingKeysWith: { a, _ in a })
    func deductible(_ e: Expense) -> Bool { byId[e.sourceId]?.kind == .freelance }
    let q = query.trimmingCharacters(in: .whitespaces)
    let shown = expenses.filter { e in
        let keep: Bool
        switch filter {
        case .all: keep = true
        case .linked: keep = e.payoutId != nil
        case .overheads: keep = e.payoutId == nil && deductible(e)
        case .notDeductible: keep = !deductible(e)
        }
        guard keep else { return false }
        if q.isEmpty { return true }
        return [e.description, e.vendor, byId[e.sourceId]?.name].compactMap { $0 }.contains { $0.localizedCaseInsensitiveContains(q) }
    }.sorted { ($0.date, $0.id) > ($1.date, $1.id) }

    var groups: [ExpenseGroup] = []
    for e in shown {
        let how = e.payoutId.flatMap { clients[$0] } ?? (deductible(e) ? "overhead" : "not deductible")
        let row = ExpenseRow(expense: e, source: byId[e.sourceId]?.name ?? "?", how: how)
        let m = monthOf(e.date)
        if groups.last?.month == m { groups[groups.count - 1].rows.append(row) } else { groups.append(ExpenseGroup(month: m, rows: [row])) }
    }
    return groups
}

/// Builds and checks a new expense the way the sheet asks for it.
func makeExpense(amount: String, description: String, vendor: String, date: String, sourceId: Int64?, payoutId: Int64?, category: String) throws -> Expense {
    guard let sid = sourceId else { throw FormError("Add a job or a business first.") }
    guard let kobo = parseAmount(amount), kobo > 0 else { throw FormError("Enter the amount, like 18,000.") }
    let d = description.trimmingCharacters(in: .whitespaces)
    guard !d.isEmpty else { throw FormError("Say what the expense was for.") }
    let v = vendor.trimmingCharacters(in: .whitespaces)
    return Expense(id: 0, sourceId: sid, date: date, description: d, vendor: v.isEmpty ? nil : v, amount: kobo, category: category, payoutId: payoutId)
}

struct FormError: LocalizedError {
    let text: String
    init(_ text: String) { self.text = text }
    var errorDescription: String? { text }
}

/// Plain-text summary for the share sheet.
func summaryText(_ sum: Summary, name: String, currency: String) -> String {
    let t = sum.tax
    func m(_ v: Int64) -> String { formatAmount(minor: v, currency: currency) }
    var lines = [
        "SimpleTax summary · \(sum.taxYear) tax year · \(name)", "",
        "Total income        \(m(t.totalIncome))",
        "Reliefs             \(m(t.totalReliefs))",
        "Taxable income      \(m(t.taxableIncome))",
        "Estimated tax       \(m(t.taxDue))",
        "Already deducted    \(m(t.taxAlreadyPaid))",
        (t.balance >= 0 ? "Still to pay        " : "Overpaid            ") + m(abs(t.balance)), "",
    ]
    lines += sum.sources.map { "\($0.source.name): gross \(m($0.gross)), tax share \(m($0.taxShare))" }
    if !t.verified { lines += ["", "Estimate only: the \(sum.taxYear) tax bands are not verified yet."] }
    return lines.joined(separator: "\n")
}

/// Net kept on one payout: what was paid less the costs linked to it.
func payoutNet(_ p: Payout, expenses: [Expense]) -> Int64 {
    p.grossAmount - expenses.filter { $0.payoutId == p.id }.reduce(0) { $0 + $1.amount }
}
