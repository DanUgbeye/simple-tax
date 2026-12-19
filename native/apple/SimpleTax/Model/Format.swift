import Foundation

let months = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"]

private func parts(_ d: String) -> (Int, Int, Int)? {
    let p = d.split(separator: "-").compactMap { Int($0) }
    guard p.count == 3, (1...12).contains(p[1]) else { return nil }
    return (p[0], p[1], p[2])
}

/// "2026-09-20" → "20 Sep".
func shortDate(_ d: String) -> String { parts(d).map { "\($0.2) \(months[$0.1 - 1].prefix(3))" } ?? d }
/// "2026-09-20" → "20 Sep 2026".
func longDate(_ d: String) -> String { parts(d).map { "\($0.2) \(months[$0.1 - 1].prefix(3)) \($0.0)" } ?? d }
func monthOf(_ d: String) -> String { parts(d).map { months[$0.1 - 1] } ?? "Undated" }

func dateFrom(_ d: String) -> Date? {
    guard let (y, m, day) = parts(d) else { return nil }
    return Calendar(identifier: .gregorian).date(from: DateComponents(year: y, month: m, day: day))
}

func isoDate(_ date: Date) -> String {
    let c = Calendar(identifier: .gregorian).dateComponents([.year, .month, .day], from: date)
    return String(format: "%04d-%02d-%02d", c.year ?? 0, c.month ?? 0, c.day ?? 0)
}

let categories: [(key: String, label: String)] = [
    ("subcontractor", "Subcontractor"), ("materials", "Materials"), ("software", "Software"),
    ("equipment", "Equipment"), ("travel", "Travel"), ("internet & phone", "Internet & phone"),
    ("professional fees", "Professional fees"), ("bank charges", "Bank charges"), ("other", "Other"),
]

func categoryLabel(_ c: String) -> String { categories.first { $0.key == c }?.label ?? c }

/// SF Symbol for a category.
func categorySymbol(_ c: String) -> String {
    switch c {
    case "subcontractor": "chevron.left.forwardslash.chevron.right"
    case "materials": "shippingbox"
    case "software": "square.stack.3d.up"
    case "equipment": "laptopcomputer"
    case "travel": "car"
    case "internet & phone": "wifi"
    case "professional fees": "briefcase"
    case "bank charges": "building.columns"
    default: "doc.text"
    }
}

let reliefKinds: [ReliefKind] = [.rent, .lifeAssurance, .pension, .nhf, .nhis, .mortgageInterest]

func reliefLabel(_ k: ReliefKind) -> String {
    switch k {
    case .rent: "Rent relief"
    case .lifeAssurance: "Life insurance premium"
    case .pension: "Pension contribution"
    case .nhf: "NHF contribution"
    case .nhis: "NHIS contribution"
    case .mortgageInterest: "Mortgage interest"
    }
}

func reliefHint(_ k: ReliefKind) -> String {
    switch k {
    case .rent: "20% of annual rent, capped"
    case .lifeAssurance: "Premiums on your own life"
    case .pension: "Voluntary contributions to your RSA"
    case .nhf: "National Housing Fund, 2.5% of basic"
    case .nhis: "Health insurance scheme"
    case .mortgageInterest: "Interest on a home you live in"
    }
}

func reliefSymbol(_ k: ReliefKind) -> String {
    switch k {
    case .rent, .mortgageInterest: "house"
    case .lifeAssurance: "heart.text.square"
    case .pension: "banknote"
    case .nhf: "building.columns"
    case .nhis: "cross.case"
    }
}

func sourceSymbol(_ s: Source) -> String {
    if s.kind == .salaried { return "briefcase" }
    return s.name.localizedCaseInsensitiveContains("tutor") ? "book" : "paintbrush.pointed"
}

func kindLabel(_ k: SourceKind) -> String { k == .salaried ? "Salaried" : "Freelance" }

func initials(_ name: String) -> String {
    name.split(separator: " ").prefix(2).compactMap { $0.first.map { String($0).uppercased() } }.joined()
}

func plural(_ n: Int, _ one: String, _ many: String? = nil) -> String { "\(n) \(n == 1 ? one : (many ?? one + "s"))" }

func pct(_ f: Double, decimals: Int? = nil) -> String {
    let d = decimals ?? (f * 100 < 10 ? 1 : 0)
    return String(format: "%.\(d)f%%", f * 100)
}

/// "18,000" or "18000.50" → kobo, or nil if it isn't an amount.
func parseAmount(_ text: String) -> Int64? {
    let clean = text.filter { $0.isNumber || $0 == "." }
    guard !clean.isEmpty, let d = Decimal(string: clean, locale: Locale(identifier: "en_US_POSIX")) else { return nil }
    var kobo = d * 100
    var rounded = Decimal()
    NSDecimalRound(&rounded, &kobo, 0, .plain)
    return Int64(exactly: NSDecimalNumber(decimal: rounded).int64Value)
}
