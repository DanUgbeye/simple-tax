import SwiftUI

struct ExpensesView: View {
    @Environment(AppModel.self) private var model
    @State private var query = ""
    @State private var filter = ExpenseFilter.all

    var body: some View {
        let _ = model.revision
        if let s = model.session {
            Group {
                switch Result(catching: { (try s.expenses(taxYear: model.year), try s.sources(), try s.payouts(taxYear: nil)) }) {
                case .success(let (all, sources, payouts)):
                    let groups = expenseGroups(all, sources: sources, payouts: payouts, filter: filter, query: query)
                    let rows = groups.flatMap(\.rows)
                    List {
                        Section {
                            Chips(items: ExpenseFilter.allCases, label: \.rawValue, selection: $filter)
                        }
                        .listRowBackground(Color.clear)
                        .listRowInsets(EdgeInsets())

                        Section {
                            HStack(alignment: .lastTextBaseline) {
                                VStack(alignment: .leading, spacing: 2) {
                                    Mono("Total costs · \(String(model.year))")
                                    Text(model.short(rows.reduce(0) { $0 + $1.expense.amount })).font(.title2.bold()).monospacedDigit()
                                }
                                Spacer()
                                Text(plural(rows.count, "expense")).font(.footnote).foregroundStyle(.secondary)
                            }
                        }
                        .listRowBackground(Color.clear)
                        .listRowInsets(EdgeInsets(top: 0, leading: 16, bottom: 0, trailing: 16))  // clear of the rounded corners

                        ForEach(groups) { g in
                            Section {
                                ForEach(g.rows) { r in
                                    RecordRow(title: r.expense.description, subtitle: "\(r.source) · \(r.how)",
                                              value: model.short(r.expense.amount), note: shortDate(r.expense.date),
                                              symbol: categorySymbol(r.expense.category))
                                }
                            } header: {
                                Mono(g.month)
                            }
                        }
                        if rows.isEmpty {
                            Text(all.isEmpty ? "No expenses this year. Add one with +." : "Nothing matches.")
                                .foregroundStyle(.secondary)
                                .listRowBackground(Color.clear)
                        }
                    }
                    .listStyle(.insetGrouped)
                    .listSectionSpacing(16)
                case .failure(let e):
                    LoadError(error: e)
                }
            }
            .searchable(text: $query, prompt: "Search expenses")
            .navigationTitle("Expenses")
            .rootToolbar(model) { model.draft = ExpenseDraft() }
        }
    }
}

struct NewExpenseView: View {
    @Environment(AppModel.self) private var model
    @Environment(\.dismiss) private var dismiss
    let draft: ExpenseDraft

    @State private var amount = ""
    @State private var description = ""
    @State private var vendor = ""
    @State private var date = Date()
    @State private var sourceId: Int64?
    @State private var payoutId: Int64?
    @State private var category = "software"
    @State private var error: String?
    @FocusState private var amountFocused: Bool

    var body: some View {
        if let s = model.session {
            let sources = ((try? s.sources()) ?? []).filter { !$0.archived }
            let payouts = ((try? s.payouts(taxYear: nil)) ?? []).filter { $0.sourceId == sourceId }.sorted { $0.date > $1.date }
            NavigationStack {
                Form {
                    Section {
                        VStack(spacing: 4) {
                            Mono("Amount")
                            HStack(alignment: .firstTextBaseline, spacing: 2) {
                                Text(amountParts(minor: 0, currency: model.currency).symbol).font(.system(size: 26, weight: .semibold)).foregroundStyle(.secondary)
                                TextField("0", text: $amount)
                                    .keyboardType(.decimalPad)
                                    .font(.system(size: 44, weight: .bold))
                                    .monospacedDigit()
                                    .fixedSize()
                                    .focused($amountFocused)
                            }
                            Text("Deducted in \(isoDate(date).prefix(4)), the year it was paid").font(.footnote).foregroundStyle(.secondary)
                        }
                        .frame(maxWidth: .infinity)
                    }
                    .listRowBackground(Color.clear)

                    Section {
                        TextField("Description", text: $description, prompt: Text("Domain + hosting"))
                        DatePicker("Date paid", selection: $date, displayedComponents: .date)
                        TextField("Paid to", text: $vendor, prompt: Text("Paid to (optional)"))
                    }

                    Section {
                        Picker("Source", selection: $sourceId) {
                            ForEach(sources, id: \.id) { Text($0.name).tag(Optional($0.id)) }
                        }
                        Picker("Linked payout", selection: $payoutId) {
                            Text("None").tag(Int64?.none)
                            ForEach(payouts, id: \.id) { p in Text("\(p.client) · \(shortDate(p.date))").tag(Optional(p.id)) }
                        }
                        .disabled(payouts.isEmpty)
                        Picker("Category", selection: $category) {
                            ForEach(categories, id: \.key) { Text($0.label).tag($0.key) }
                        }
                    } header: {
                        Mono("Income source")
                    } footer: {
                        Text("Linked costs reduce that payout's profit. They keep their own payment year.")
                    }

                    if let error {
                        Section { Text(error).foregroundStyle(.red) }
                    }
                }
                .navigationTitle("New expense")
                .navigationBarTitleDisplayMode(.inline)
                .toolbar {
                    ToolbarItem(placement: .cancellationAction) { Button("Cancel") { dismiss() } }
                    ToolbarItem(placement: .confirmationAction) { Button("Save", action: save).fontWeight(.semibold) }
                }
                .onAppear {
                    if sourceId == nil {
                        sourceId = draft.sourceId ?? sources.first { $0.kind == .freelance }?.id ?? sources.first?.id
                        payoutId = draft.payoutId
                    }
                    amountFocused = true
                }
                .onChange(of: sourceId) { oldValue, _ in
                    if oldValue != nil { payoutId = nil }
                }
            }
        }
    }

    private func save() {
        do {
            let e = try makeExpense(amount: amount, description: description, vendor: vendor, date: isoDate(date),
                                    sourceId: sourceId, payoutId: payoutId, category: category)
            if let failure = model.write({ _ = try $0.saveExpense(e: e) }) {
                error = failure
                return
            }
            if let y = Int32(e.date.prefix(4)) { model.year = y }
            dismiss()
        } catch {
            self.error = message(error)
        }
    }
}

/// A sheet with a form, Cancel and a save button that shows the core's refusal, if any.
struct FormSheet<Content: View>: View {
    @Environment(\.dismiss) private var dismiss
    let title: String
    var confirm = "Save"
    let save: () -> String?
    @ViewBuilder let content: () -> Content
    @State private var error: String?

    var body: some View {
        NavigationStack {
            Form {
                content()
                if let error { Section { Text(error).foregroundStyle(.red) } }
            }
            .navigationTitle(title)
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) { Button("Cancel") { dismiss() } }
                ToolbarItem(placement: .confirmationAction) {
                    Button(confirm) {
                        error = save()
                        if error == nil { dismiss() }
                    }
                    .fontWeight(.semibold)
                }
            }
        }
        .presentationDetents([.medium, .large])
    }
}

private func amount(_ text: String, _ what: String, optional: Bool = false) throws -> Int64 {
    if optional && text.trimmingCharacters(in: .whitespaces).isEmpty { return 0 }
    guard let v = parseAmount(text) else { throw FormError("Enter \(what), like 18,000.") }
    return v
}

struct NewSourceForm: View {
    @Environment(AppModel.self) private var model
    @State private var kind = SourceKind.freelance
    @State private var name = ""
    @State private var detail = ""

    var body: some View {
        FormSheet(title: "New source", confirm: "Add", save: {
            if name.trimmingCharacters(in: .whitespaces).isEmpty { return "Add a name." }
            let d = detail.trimmingCharacters(in: .whitespaces)
            return model.write { _ = try $0.saveSource(source: Source(id: 0, kind: kind, name: name.trimmingCharacters(in: .whitespaces), detail: d.isEmpty ? nil : d, archived: false)) }
        }) {
            Picker("Kind", selection: $kind) {
                Text("Job (salaried)").tag(SourceKind.salaried)
                Text("Business or side income").tag(SourceKind.freelance)
            }
            TextField("Name", text: $name)
            TextField("What it is (optional)", text: $detail)
        }
    }
}

struct PayoutForm: View {
    @Environment(AppModel.self) private var model
    let source: Source
    @State private var client = ""
    @State private var date = Date()
    @State private var gross = ""
    @State private var wht = ""
    @State private var note = ""

    var body: some View {
        FormSheet(title: "Record payout", save: {
            if client.trimmingCharacters(in: .whitespaces).isEmpty { return "Who paid you?" }
            do {
                let g = try amount(gross, "the amount")
                let w = try amount(wht, "the WHT", optional: true)
                let n = note.trimmingCharacters(in: .whitespaces)
                return model.write { _ = try $0.savePayout(p: Payout(id: 0, sourceId: source.id, date: isoDate(date), client: client.trimmingCharacters(in: .whitespaces), description: n.isEmpty ? nil : n, grossAmount: g, whtDeducted: w)) }
            } catch { return message(error) }
        }) {
            TextField("Client", text: $client)
            DatePicker("Date paid", selection: $date, displayedComponents: .date)
            TextField("Amount received", text: $gross).keyboardType(.decimalPad)
            TextField("WHT deducted (optional)", text: $wht).keyboardType(.decimalPad)
            TextField("For (optional)", text: $note)
        }
    }
}

struct PayslipForm: View {
    @Environment(AppModel.self) private var model
    let source: Source
    @State private var period = "\(months[Calendar.current.component(.month, from: Date()) - 1])"
    @State private var gross = ""
    @State private var paye = ""
    @State private var pension = ""
    @State private var nhf = ""

    var body: some View {
        FormSheet(title: "Add payslip", save: {
            do {
                let g = try amount(gross, "the gross pay")
                let p = try amount(paye, "the PAYE", optional: true)
                let pe = try amount(pension, "the pension", optional: true)
                let n = try amount(nhf, "the NHF", optional: true)
                let label = "\(period.trimmingCharacters(in: .whitespaces)) \(model.year)"
                return model.write { _ = try $0.savePayslip(p: Payslip(id: 0, sourceId: source.id, taxYear: model.year, periodLabel: label, grossPay: g, payeDeducted: p, pension: pe, nhf: n, nhis: 0)) }
            } catch { return message(error) }
        }) {
            Picker("Month", selection: $period) { ForEach(months, id: \.self) { Text($0).tag($0) } }
            TextField("Gross pay", text: $gross).keyboardType(.decimalPad)
            TextField("PAYE deducted", text: $paye).keyboardType(.decimalPad)
            TextField("Pension (optional)", text: $pension).keyboardType(.decimalPad)
            TextField("NHF (optional)", text: $nhf).keyboardType(.decimalPad)
        }
    }
}

struct ReliefForm: View {
    @Environment(AppModel.self) private var model
    @State var kind: ReliefKind
    @State private var detail = ""
    @State private var value = ""

    var body: some View {
        FormSheet(title: "Claim a relief", confirm: "Claim", save: {
            do {
                let v = try amount(value, "the amount")
                return model.write { _ = try $0.saveRelief(r: Relief(id: 0, taxYear: model.year, kind: kind, detail: detail.trimmingCharacters(in: .whitespaces), amount: v)) }
            } catch { return message(error) }
        }) {
            Picker("Relief", selection: $kind) { ForEach(reliefKinds, id: \.self) { Text(reliefLabel($0)).tag($0) } }
            TextField("Details", text: $detail, prompt: Text(kind == .rent ? "Flat in Yaba" : "Policy or account"))
            TextField(kind == .rent ? "Annual rent paid" : "Amount for the year", text: $value).keyboardType(.decimalPad)
            Section { Text(reliefHint(kind)).foregroundStyle(.secondary) }
        }
    }
}
