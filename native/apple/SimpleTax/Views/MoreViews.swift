import SwiftUI

struct ReliefsView: View {
    @Environment(AppModel.self) private var model
    @State private var claiming: ReliefKind?

    var body: some View {
        let _ = model.revision
        if let s = model.session {
            Group {
                switch Result(catching: { (try s.summary(taxYear: model.year), try s.reliefs(taxYear: model.year)) }) {
                case .success(let (sum, reliefs)):
                    let t = sum.tax
                    let unclaimed = reliefKinds.filter { k in !reliefs.contains { $0.kind == k } && k != .pension && k != .nhf }
                    List {
                        Section {
                            VStack(alignment: .leading, spacing: 4) {
                                Mono("Total reliefs · \(String(sum.taxYear))")
                                AmountText(minor: t.totalReliefs)
                                Text("Reduces taxable income before tax is worked out.").font(.footnote).foregroundStyle(.secondary)
                            }
                            LineItem(label: "Pension, NHF and NHIS (payslips)", value: model.money(t.statutoryDeductions))
                            LineItem(label: "Rent relief", value: model.money(t.rentRelief))
                            LineItem(label: "Other reliefs", value: model.money(t.otherReliefs))
                        }
                        Section {
                            ForEach(reliefs, id: \.id) { r in
                                let rent = r.kind == .rent
                                RecordRow(title: reliefLabel(r.kind), subtitle: r.detail.isEmpty ? reliefHint(r.kind) : r.detail,
                                          value: model.short(rent ? t.rentRelief : r.amount), note: rent ? "of \(model.short(r.amount)) rent" : nil,
                                          symbol: reliefSymbol(r.kind), tint: .action)
                            }
                            if reliefs.isEmpty { Text("Nothing claimed this year.").foregroundStyle(.secondary) }
                        } header: {
                            Mono("Claimed · \(reliefs.count)")
                        } footer: {
                            Text("Applied before tax. Reliefs lower taxable income, not the tax itself.")
                        }
                        if !unclaimed.isEmpty {
                            Section {
                                ForEach(unclaimed, id: \.self) { k in
                                    Button { claiming = k } label: {
                                        HStack {
                                            RecordRow(title: reliefLabel(k), subtitle: reliefHint(k), symbol: reliefSymbol(k), tint: .orange)
                                            Image(systemName: "plus").foregroundStyle(Color.action)
                                        }
                                    }
                                    .buttonStyle(.plain)
                                }
                            } header: {
                                Mono("You may also qualify")
                            }
                        }
                    }
                    .listStyle(.insetGrouped)
                case .failure(let e):
                    LoadError(error: e)
                }
            }
            .navigationTitle("Reliefs")
            .rootToolbar(model) { claiming = .rent }
            .sheet(item: $claiming) { ReliefForm(kind: $0) }
        }
    }
}

extension ReliefKind: Identifiable {
    public var id: Self { self }
}

struct ReportsView: View {
    @Environment(AppModel.self) private var model

    var body: some View {
        let _ = model.revision
        if let s = model.session {
            let years = (try? s.years(currentYear: currentYear())) ?? [model.year]
            @Bindable var model = model
            Group {
                switch Result(catching: { try s.summary(taxYear: model.year) }) {
                case .success(let sum):
                    let t = sum.tax
                    List {
                        Section {
                            HStack(spacing: 12) {
                                IconBadge(symbol: "doc.text", tint: .action)
                                VStack(alignment: .leading) {
                                    Text("Tax summary · \(String(sum.taxYear))").font(.headline)
                                    Text("All sources · made on this iPhone").font(.footnote).foregroundStyle(.secondary)
                                }
                            }
                            Chips(items: years, label: { String($0) }, selection: $model.year)
                            ShareLink(item: summaryText(sum, name: s.profile().name, currency: model.currency),
                                      subject: Text("SimpleTax summary \(String(sum.taxYear))")) {
                                WideLabel(text: "Share summary", symbol: "square.and.arrow.up")
                            }
                            .buttonStyle(.borderedProminent)
                            .controlSize(.large)
                        }
                        Section {
                            LineItem(label: "Income after costs", value: model.money(t.totalIncome))
                            LineItem(label: "Reliefs", value: model.minus(t.totalReliefs))
                            LineItem(label: "Taxable income", value: model.money(t.taxableIncome), strong: true)
                            LineItem(label: "Estimated tax", value: model.money(t.taxDue))
                            LineItem(label: "Already deducted", value: model.minus(t.taxAlreadyPaid))
                            LineItem(label: t.balance >= 0 ? "Still to pay" : "Overpaid", value: model.money(abs(t.balance)), strong: true)
                        } header: {
                            Mono("In this report")
                        } footer: {
                            Text("Reports never leave this iPhone. Share one when you choose.")
                        }
                    }
                    .listStyle(.insetGrouped)
                case .failure(let e):
                    LoadError(error: e)
                }
            }
            .navigationTitle("Reports")
        }
    }
}

struct SettingsView: View {
    @Environment(AppModel.self) private var model

    var body: some View {
        let s = model.session
        let profile = s?.profile()
        let sum = try? s?.summary(taxYear: model.year)
        List {
            if let profile {
                Section {
                    HStack(spacing: 14) {
                        AvatarView(name: profile.name, size: 48)
                        VStack(alignment: .leading) {
                            Text(profile.name).font(.headline)
                            Text("Personal · \(profile.currency) (\(amountParts(minor: 0, currency: profile.currency).symbol))").font(.footnote).foregroundStyle(.secondary)
                        }
                    }
                }
            }
            Section {
                Button { model.lock() } label: { Label("Lock now", systemImage: "lock") }
                LabeledContent { Text("After 5 min") } label: { Label("Auto-lock", systemImage: "timer") }
            } header: {
                Mono("Security")
            } footer: {
                Text("Your records are encrypted on this iPhone with your passcode.")
            }
            Section {
                LabeledContent {
                    if let t = sum?.tax {
                        t.verified ? Tag(text: "Verified", color: .green) : Tag(text: "Not verified", color: .orange)
                    }
                } label: {
                    Label("Tax bands \(String(model.year))", systemImage: "scalemass")
                }
                LabeledContent { Text("\(sum?.recordCount ?? 0)") } label: { Label("Records", systemImage: "internaldrive") }
                Button { model.lock() } label: { Label("Switch profile", systemImage: "person.2") }
            } header: {
                Mono("Data")
            } footer: {
                Text(sum?.tax.regime ?? "")
            }
            Section {
                Text("SimpleTax 0.3.0 · native app on the shared Rust core").font(.footnote).foregroundStyle(.secondary)
            }
            .listRowBackground(Color.clear)
        }
        .listStyle(.insetGrouped)
        .navigationTitle("Settings")
    }
}
