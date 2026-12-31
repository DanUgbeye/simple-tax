import SwiftUI

struct IncomeView: View {
    @Environment(AppModel.self) private var model
    @State private var adding = false

    var body: some View {
        let _ = model.revision
        if let s = model.session {
            Group {
                switch Result(catching: { (try s.summary(taxYear: model.year), try s.payouts(taxYear: model.year), try s.payslips(taxYear: model.year)) }) {
                case .success(let (sum, payouts, slips)):
                    let costs = sum.sources.reduce(Int64(0)) { $0 + $1.deductibleCosts }
                    List {
                        Section {
                            VStack(alignment: .leading, spacing: 4) {
                                Mono("Total gross · \(String(sum.taxYear))")
                                AmountText(minor: sum.totalGross)
                            }
                            HStack {
                                VStack(alignment: .leading) { Mono("Costs"); Text(model.short(costs)).monospacedDigit() }
                                Spacer()
                                VStack(alignment: .leading) { Mono("Net kept"); Text(model.short(sum.totalGross - costs)).monospacedDigit().foregroundStyle(Color.action) }
                                Spacer()
                            }
                        }
                        Section {
                            ForEach(sum.sources, id: \.source.id) { sy in
                                let id = sy.source.id
                                let count = sy.source.kind == .salaried
                                    ? plural(slips.filter { $0.sourceId == id }.count, "payslip")
                                    : plural(payouts.filter { $0.sourceId == id }.count, "payout")
                                NavigationLink(value: Route.source(id)) {
                                    SourceYearRow(sy: sy, value: model.short(sy.net), note: "gross \(model.short(sy.gross))", subtitle: "\(kindLabel(sy.source.kind)) · \(count)")
                                }
                            }
                            if sum.sources.isEmpty { Text("No sources yet. Add your job or a business with +.").foregroundStyle(.secondary) }
                        } header: {
                            SectionHeader(text: "Sources · \(sum.sources.count)")
                        } footer: {
                            Text("Each source keeps its own payouts or payslips and costs. Freelance losses stay inside their source.")
                        }
                    }
                    .listStyle(.insetGrouped)
                    .listSectionSpacing(16)
                case .failure(let e):
                    LoadError(error: e)
                }
            }
            .navigationTitle("Income")
            .rootToolbar(model) { adding = true }
            .sheet(isPresented: $adding) { NewSourceForm() }
        }
    }
}

struct SourceView: View {
    @Environment(AppModel.self) private var model
    let id: Int64
    @State private var tab = 0
    @State private var recording = false

    var body: some View {
        let _ = model.revision
        if let s = model.session {
            let y = model.year
            Group {
                switch Result(catching: { () throws -> (Source, SourceYear?, [Payout], [Payslip], [Expense]) in
                    guard let source = try s.sources().first(where: { $0.id == id }) else { throw FormError("This source is gone.") }
                    return (source,
                            try s.summary(taxYear: y).sources.first { $0.source.id == id },
                            try s.payouts(taxYear: y).filter { $0.sourceId == id }.sorted { $0.date > $1.date },
                            try s.payslips(taxYear: y).filter { $0.sourceId == id },
                            try s.expenses(taxYear: y).filter { $0.sourceId == id }.sorted { $0.date > $1.date })
                }) {
                case .success(let (source, sy, payouts, slips, costs)):
                    content(source, sy, payouts, slips, costs)
                        .navigationTitle(source.name)
                        .sheet(isPresented: $recording) {
                            if source.kind == .salaried { PayslipForm(source: source) } else { PayoutForm(source: source) }
                        }
                case .failure(let e):
                    LoadError(error: e)
                }
            }
            .toolbar { ToolbarItem(placement: .topBarTrailing) { YearMenu() } }
        }
    }

    private func content(_ source: Source, _ sy: SourceYear?, _ payouts: [Payout], _ slips: [Payslip], _ costs: [Expense]) -> some View {
        let salaried = source.kind == .salaried
        return List {
            Section {
                Text([kindLabel(source.kind), source.detail].compactMap { $0 }.joined(separator: " · ")).foregroundStyle(.secondary)
            }
            .listRowBackground(Color.clear)
            .listRowInsets(EdgeInsets(top: 0, leading: 4, bottom: 0, trailing: 4))

            Section {
                HStack(alignment: .top) {
                    stat("Gross", model.short(sy?.gross ?? 0), accent: false)
                    stat("Costs", model.short(sy?.costs ?? 0), accent: false)
                    stat("Net kept", model.short(sy?.net ?? 0), accent: true)
                }
            }

            Section {
                Picker("Show", selection: $tab) {
                    Text(salaried ? "Payslips · \(slips.count)" : "Payouts · \(payouts.count)").tag(0)
                    Text("Expenses · \(costs.count)").tag(1)
                }
                .pickerStyle(.segmented)
            }
            .listRowBackground(Color.clear)
            .listRowInsets(EdgeInsets())

            if !salaried {
                Section {
                    Label("Losses stay here. If costs exceed payouts, this source counts as zero profit.", systemImage: "info.circle")
                        .font(.footnote).foregroundStyle(.secondary)
                }
            }

            Section {
                if tab == 1 {
                    ForEach(costs, id: \.id) { e in
                        RecordRow(title: e.description, subtitle: "\(shortDate(e.date)) · \(categoryLabel(e.category))", value: model.short(e.amount), symbol: categorySymbol(e.category))
                    }
                    if costs.isEmpty { Text("No costs this year").foregroundStyle(.secondary) }
                } else if salaried {
                    ForEach(slips, id: \.id) { p in
                        RecordRow(title: p.periodLabel, subtitle: "PAYE \(model.short(p.payeDeducted)) · pension \(model.short(p.pension))", value: model.short(p.grossPay))
                    }
                    if slips.isEmpty { Text("No payslips this year").foregroundStyle(.secondary) }
                } else {
                    ForEach(payouts, id: \.id) { p in
                        NavigationLink(value: Route.payout(p.id)) {
                            RecordRow(title: p.client,
                                      subtitle: [shortDate(p.date), p.description].compactMap { $0 }.joined(separator: " · "),
                                      value: p.grossAmount == 0 ? "—" : model.short(payoutNet(p, expenses: costs)),
                                      note: p.grossAmount == 0 ? "no amount yet" : "gross \(model.short(p.grossAmount))")
                        }
                    }
                    if payouts.isEmpty { Text("No payouts this year").foregroundStyle(.secondary) }
                }
            } header: {
                Mono(String(model.year))
            } footer: {
                if salaried && tab == 1 { Text("A job's costs are kept for your records. They don't reduce PAYE income.") }
            }

            Section {
                Button {
                    if tab == 1 { model.draft = ExpenseDraft(sourceId: id) } else { recording = true }
                } label: {
                    WideLabel(text: tab == 1 ? "Add expense" : (salaried ? "Add payslip" : "Record payout"), symbol: "plus")
                }
                .buttonStyle(.borderedProminent)
                .controlSize(.large)
            }
            .listRowBackground(Color.clear)
            .listRowInsets(EdgeInsets())
        }
        .listStyle(.insetGrouped)
        .listSectionSpacing(16)
    }

    private func stat(_ label: String, _ value: String, accent: Bool) -> some View {
        VStack(alignment: .leading, spacing: 4) {
            Mono(label)
            Text(value).font(.headline).monospacedDigit().foregroundStyle(accent ? Color.action : .primary).lineLimit(1).minimumScaleFactor(0.6)
        }
        .frame(maxWidth: .infinity, alignment: .leading)
    }
}

struct PayoutView: View {
    @Environment(AppModel.self) private var model
    let id: Int64

    var body: some View {
        let _ = model.revision
        if let s = model.session {
            Group {
                switch Result(catching: { try s.payoutDetail(id: id) }) {
                case .success(let d):
                    let p = d.payout
                    List {
                        Section {
                            Text([p.description, longDate(p.date)].compactMap { $0 }.joined(separator: " · ")).foregroundStyle(.secondary)
                        }
                        .listRowBackground(Color.clear)
                        .listRowInsets(EdgeInsets(top: 0, leading: 4, bottom: 0, trailing: 4))

                        Section {
                            VStack(alignment: .leading, spacing: 4) {
                                Mono("Net kept")
                                AmountText(minor: d.net)
                            }
                            LineItem(label: "Gross received", value: model.money(p.grossAmount))
                            LineItem(label: "− Linked job costs", value: model.minus(d.linkedTotal))
                            LineItem(label: "= Net kept", value: model.money(d.net), strong: true)
                            HStack {
                                VStack(alignment: .leading, spacing: 2) {
                                    Text("Withholding credit")
                                    Text("Offsets your tax bill. Not subtracted.").font(.caption).foregroundStyle(.secondary)
                                }
                                Spacer()
                                Text(model.money(p.whtDeducted)).monospacedDigit()
                            }
                        }

                        Section {
                            ForEach(d.linkedExpenses, id: \.id) { e in
                                let year = e.date.prefix(4)
                                RecordRow(title: e.description,
                                          subtitle: shortDate(e.date) + (year != p.date.prefix(4) ? " · deducted in \(year)" : (e.vendor.map { " · \($0)" } ?? "")),
                                          value: model.short(e.amount), symbol: categorySymbol(e.category))
                            }
                            if d.linkedExpenses.isEmpty { Text("No costs linked yet.").foregroundStyle(.secondary) }
                        } header: {
                            SectionHeader(text: "Linked expenses · \(d.linkedExpenses.count)", action: "Add") {
                                model.draft = ExpenseDraft(sourceId: p.sourceId, payoutId: p.id)
                            }
                        } footer: {
                            Text("Linked costs reduce this payout's profit. They still count once, in the year they were paid.")
                        }
                    }
                    .listStyle(.insetGrouped)
                    .listSectionSpacing(16)
                    .navigationTitle(p.client)
                case .failure(let e):
                    LoadError(error: e)
                }
            }
        }
    }
}
