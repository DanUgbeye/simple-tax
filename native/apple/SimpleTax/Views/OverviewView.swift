import SwiftUI

struct OverviewView: View {
    @Environment(AppModel.self) private var model

    var body: some View {
        let _ = model.revision
        if let s = model.session {
            Group {
                switch Result(catching: { try s.summary(taxYear: model.year) }) {
                case .success(let sum): content(sum)
                case .failure(let e): LoadError(error: e)
                }
            }
            .navigationTitle("Overview")
            .rootToolbar(model)
        }
    }

    private func content(_ sum: Summary) -> some View {
        let t = sum.tax
        return List {
            if t.configMissing || !t.verified {
                Section {
                    NavigationLink(value: Route.settings) {
                        Label {
                            Text(t.configMissing ? "No tax rules for \(String(sum.taxYear)) yet. Totals only." : "Tax bands not verified yet. Estimates only.")
                        } icon: {
                            Image(systemName: "exclamationmark.triangle").foregroundStyle(.orange)
                        }
                        .font(.subheadline)
                    }
                }
                .listRowBackground(Color.orange.opacity(0.12))
            }

            Section {
                VStack(alignment: .leading, spacing: 4) {
                    Mono("Estimated tax · \(String(sum.taxYear))")
                    AmountText(minor: t.taxDue)
                    Text("\(pct(t.effectiveRate, decimals: 1)) effective on \(model.short(t.totalIncome)) income")
                        .font(.footnote).foregroundStyle(.secondary)
                }
                .padding(.vertical, 4)
                LineItem(label: "Estimated tax", value: model.money(t.taxDue))
                LineItem(label: "− PAYE and WHT already paid", value: model.minus(t.taxAlreadyPaid))
                LineItem(label: t.balance >= 0 ? "= Still to pay" : "= Overpaid", value: model.money(abs(t.balance)), strong: true)
            }

            Section {
                HStack(spacing: 12) {
                    tile("Total income", model.short(sum.totalGross), plural(sum.sources.count, "source"), accent: false)
                    tile("Net kept", model.short(sum.netAfterTax), "after estimated tax", accent: true)
                }
            }
            .listRowBackground(Color.clear)
            .listRowInsets(EdgeInsets())

            Section {
                ForEach(sum.sources, id: \.source.id) { sy in
                    NavigationLink(value: Route.source(sy.source.id)) {
                        SourceYearRow(sy: sy, value: model.short(sy.taxShare), note: "\(pct(sy.share)) of tax",
                                      subtitle: "\(kindLabel(sy.source.kind)) · \(plural(Int(sy.records), "record"))")
                    }
                }
                if sum.sources.isEmpty { Text("No income yet. Add a job or a business under Income.").foregroundStyle(.secondary) }
            } header: {
                SectionHeader(text: "By income source", action: "See all") { model.select(.income) }
            }

            Section {
                LineItem(label: "Employment income", value: model.money(t.employmentGross))
                LineItem(label: "Side income, after costs", value: model.money(t.sideIncomeProfit))
                LineItem(label: "Income after costs", value: model.money(t.totalIncome), strong: true)
                LineItem(label: "Pension, NHF and NHIS", value: model.minus(t.statutoryDeductions))
                LineItem(label: "Rent relief", value: model.minus(t.rentRelief))
                if t.otherReliefs > 0 { LineItem(label: "Other reliefs", value: model.minus(t.otherReliefs)) }
                LineItem(label: "Taxable income", value: model.money(t.taxableIncome), strong: true)
                ForEach(t.bandCharges.filter { $0.amountInBand > 0 }, id: \.label) { b in
                    LineItem(label: "\(b.label) at \(pct(b.rate))", value: model.money(b.tax))
                }
                LineItem(label: "Tax due", value: model.money(t.taxDue), strong: true)
            } header: {
                SectionHeader(text: "How it's worked out")
            } footer: {
                Text("\(t.regime) · \(sum.recordCount) records" + (t.lastVerified.map { " · rules checked \(longDate($0))" } ?? ""))
            }
        }
        .listStyle(.insetGrouped)
        .listSectionSpacing(16)
    }

    private func tile(_ label: String, _ value: String, _ note: String, accent: Bool) -> some View {
        VStack(alignment: .leading, spacing: 4) {
            Mono(label)
            Text(value).font(.title3.bold()).monospacedDigit().foregroundStyle(accent ? Color.action : .primary)
                .lineLimit(1).minimumScaleFactor(0.7)
            Text(note).font(.footnote).foregroundStyle(.secondary)
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .padding(14)
        .background(Color.card, in: RoundedRectangle(cornerRadius: 12, style: .continuous))
    }
}

struct SourceYearRow: View {
    let sy: SourceYear
    let value: String
    let note: String
    let subtitle: String

    var body: some View {
        RecordRow(title: sy.source.name, subtitle: subtitle, value: value, note: note,
                  symbol: sourceSymbol(sy.source), tint: sy.source.kind == .salaried ? .action : .orange)
    }
}
