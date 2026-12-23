using Microsoft.UI.Xaml;
using SimpleTax.Core;
using SimpleTax.Model;
using static SimpleTax.Model.Format;

namespace SimpleTax.UI;

/// Income, one source, and one payout.
static class IncomePages {
    public static UIElement Income(Shell shell) {
        var m = shell.Model;
        var s = m.Session!.Summary(m.Year);
        var head = Ui.Card(4,
            Ui.Mono($"Income · {s.TaxYear}"),
            Ui.Amount(s.TotalGross, m.Currency, 40),
            Ui.Quiet($"{m.Money(s.Tax.TotalIncome)} after costs · {m.Money(s.Tax.TaxAlreadyPaid)} already deducted"));

        UIElement Section(SourceKind kind, string title, string description) {
            var rows = s.Sources.Where(sy => sy.Source.Kind == kind).Select(sy => {
                var paid = kind == SourceKind.Salaried ? "PAYE" : "WHT";
                var sub = string.Join(" · ", new[] { sy.Source.Detail ?? "", Plural(sy.Records, "record"), $"{paid} {m.Money(sy.Credits)}" }.Where(x => x.Length > 0));
                return Ui.Row(Ui.SourceGlyph(sy.Source), sy.Source.Name, sub, m.Money(sy.Gross), $"Net {m.Money(sy.Net)}",
                    () => m.Push(new Route.SourcePage(sy.Source.Id)));
            }).ToList();
            if (rows.Count == 0) rows.Add(Ui.Row(null, "Nothing here this year", ""));
            return Ui.Group(title, description, rows);
        }

        var body = Ui.VStack(16, head,
            Section(SourceKind.Salaried, "Jobs", "Salaried work. PAYE is taken before you're paid."),
            Section(SourceKind.Freelance, "Businesses and side income", "Freelance work and side hustles. Costs reduce the taxable profit."));
        return shell.Page("Income", $"{s.TaxYear} tax year", body, root: true,
            Ui.Action("New source", Ui.IconAdd, () => _ = Dialogs.Source(shell), accent: true));
    }

    public static UIElement Source(Shell shell, long id) {
        var m = shell.Model;
        var session = m.Session!;
        var source = session.Sources().FirstOrDefault(x => x.Id == id) ?? throw new FormException("This source is gone.");
        var s = session.Summary(m.Year);
        var sy = s.Sources.FirstOrDefault(x => x.Source.Id == id);
        var salaried = source.Kind == SourceKind.Salaried;

        var head = Ui.Card(4,
            Ui.Mono($"{KindLabel(source.Kind)} · {m.Year}"),
            Ui.Amount(sy?.Gross ?? 0, m.Currency, 40),
            sy == null ? Ui.Quiet("No records this year.") : Ui.VStack(0,
                Ui.Hairline(),
                Ui.Line(salaried ? "Gross pay" : "Payouts", m.Money(sy.Gross)),
                salaried ? Ui.Line("Pension, NHF and NHIS", m.Minus(sy.Gross - sy.Contribution)) : Ui.Line("Costs", m.Minus(sy.DeductibleCosts)),
                Ui.Line("Counts towards income", m.Money(sy.Contribution), strong: true),
                Ui.Line(salaried ? "PAYE deducted" : "WHT deducted", m.Money(sy.Credits)),
                Ui.Line("Share of the year's tax", $"{m.Money(sy.TaxShare)} ({Pct(sy.Share)})")));

        UIElement records;
        if (salaried) {
            var rows = session.Payslips(m.Year).Where(p => p.SourceId == id).Select(p =>
                Ui.Row(Ui.IconDocument, p.PeriodLabel, $"PAYE {m.Money(p.PayeDeducted)} · pension {m.Money(p.Pension)}", m.Money(p.GrossPay))).ToList();
            if (rows.Count == 0) rows.Add(Ui.Row(null, "No payslips this year", "Add one from each month's pay."));
            records = Ui.Group("Payslips", null, rows);
        } else {
            var rows = session.Payouts(m.Year).Where(p => p.SourceId == id).OrderByDescending(p => p.Date, StringComparer.Ordinal).Select(p => {
                var sub = string.Join(" · ", new[] { ShortDate(p.Date), p.Description }.Where(x => !string.IsNullOrEmpty(x)));
                var note = p.GrossAmount == 0 ? "No amount yet" : p.WhtDeducted > 0 ? $"WHT {m.Money(p.WhtDeducted)}" : "";
                return Ui.Row(Ui.IconIncome, p.Client, sub, p.GrossAmount == 0 ? "—" : m.Money(p.GrossAmount), note,
                    () => m.Push(new Route.PayoutPage(p.Id)));
            }).ToList();
            if (rows.Count == 0) rows.Add(Ui.Row(null, "No payouts this year", "Record one each time a client pays you."));
            records = Ui.Group("Payouts", "Open one to see the costs linked to it.", rows);
        }

        var costs = session.Expenses(m.Year).Where(e => e.SourceId == id).OrderByDescending(e => e.Date, StringComparer.Ordinal).ToList();
        var body = Ui.VStack(16, head, records,
            costs.Count == 0 ? null : Ui.Group("Costs", salaried ? "Tracked only: a job's costs don't reduce PAYE income." : null,
                costs.Select(e => Ui.Row(Ui.CategoryGlyph(e.Category), e.Description, $"{ShortDate(e.Date)} · {CategoryLabel(e.Category)}", m.Money(e.Amount)))));
        return shell.Page(source.Name, source.Detail ?? KindLabel(source.Kind), body, root: false,
            Ui.Action("Add expense", Ui.IconAdd, () => _ = Dialogs.Expense(shell, sourceId: id)),
            salaried ? Ui.Action("Add payslip", Ui.IconDocument, () => _ = Dialogs.Payslip(shell, source), accent: true)
                     : Ui.Action("Record payout", Ui.IconIncome, () => _ = Dialogs.Payout(shell, source), accent: true));
    }

    public static UIElement Payout(Shell shell, long id) {
        var m = shell.Model;
        var d = m.Session!.PayoutDetail(id);
        var p = d.Payout;
        var withholding = Ui.Card(4,
            Ui.Strong($"Withholding tax: {m.Money(p.WhtDeducted)}"),
            Ui.Quiet("The client paid this to the tax office for you. It's a credit against your tax bill, not a cost, so it isn't taken off what you kept."));
        withholding.Background = Theme.Get<Microsoft.UI.Xaml.Media.Brush>("LayerFillColorAltBrush");

        var head = Ui.Card(4,
            Ui.Mono($"Payout · {LongDate(p.Date)}"),
            Ui.Amount(d.Net, m.Currency, 40),
            Ui.Quiet("kept after the costs linked to this job"),
            Ui.Hairline(),
            Ui.Line("Gross received", m.Money(p.GrossAmount)),
            Ui.Line("Linked job costs", m.Minus(d.LinkedTotal)),
            Ui.Line("Net kept", m.Money(d.Net), strong: true));

        var rows = d.LinkedExpenses.Select(e => Ui.Row(Ui.CategoryGlyph(e.Category), e.Description,
            string.Join(" · ", new[] { ShortDate(e.Date), e.Vendor, CategoryLabel(e.Category) }.Where(x => !string.IsNullOrEmpty(x))), m.Money(e.Amount))).ToList();
        if (rows.Count == 0) rows.Add(Ui.Row(null, "No costs linked", "Add one for this job below."));

        var body = Ui.VStack(16, head, p.WhtDeducted > 0 ? withholding : null,
            p.Description is { Length: > 0 } desc ? Ui.Quiet(desc) : null,
            Ui.Group("Linked costs", "Costs incurred for this job. They still count once, against the business.", rows));
        return shell.Page(p.Client, LongDate(p.Date), body, root: false,
            Ui.Action("Add a cost for this job", Ui.IconAdd, () => _ = Dialogs.Expense(shell, sourceId: p.SourceId, payoutId: p.Id), accent: true));
    }
}
