using SimpleTax.Core;

namespace SimpleTax.Model;

enum ExpenseFilter { All, Linked, Overheads, NotDeductible }

/// One row of the Expenses list. How: the payout it's for, "overhead", or "not deductible".
record ExpenseRow(Expense Expense, string Source, string How);

record ExpenseGroup(string Month, long Total, List<ExpenseRow> Rows);

/// A form the user filled in wrongly; the message is shown as is.
class FormException(string message) : Exception(message);

static class Logic {
    public static string FilterLabel(ExpenseFilter f) => f switch {
        ExpenseFilter.Linked => "Linked",
        ExpenseFilter.Overheads => "Overheads",
        ExpenseFilter.NotDeductible => "Not deductible",
        _ => "All",
    };

    /// The Expenses list: filtered, searched, newest first, grouped by month.
    public static List<ExpenseGroup> ExpenseGroups(IEnumerable<Expense> expenses, IEnumerable<Source> sources, IEnumerable<Payout> payouts, ExpenseFilter filter, string query) {
        var byId = sources.ToDictionary(s => s.Id);
        var clients = new Dictionary<long, string>();
        foreach (var p in payouts) clients.TryAdd(p.Id, p.Client);
        bool Deductible(Expense e) => byId.TryGetValue(e.SourceId, out var s) && s.Kind == SourceKind.Freelance;
        var q = query.Trim();

        var shown = expenses.Where(e => filter switch {
            ExpenseFilter.Linked => e.PayoutId != null,
            ExpenseFilter.Overheads => e.PayoutId == null && Deductible(e),
            ExpenseFilter.NotDeductible => !Deductible(e),
            _ => true,
        }).Where(e => q.Length == 0 || new[] { e.Description, e.Vendor, byId.GetValueOrDefault(e.SourceId)?.Name }
            .Any(t => t != null && t.Contains(q, StringComparison.CurrentCultureIgnoreCase)))
          .OrderByDescending(e => e.Date, StringComparer.Ordinal).ThenByDescending(e => e.Id);

        var groups = new List<ExpenseGroup>();
        foreach (var e in shown) {
            var how = e.PayoutId is long pid && clients.TryGetValue(pid, out var c) ? c : Deductible(e) ? "overhead" : "not deductible";
            var row = new ExpenseRow(e, byId.GetValueOrDefault(e.SourceId)?.Name ?? "?", how);
            var m = Format.MonthOf(e.Date);
            if (groups.Count > 0 && groups[^1].Month == m) {
                var g = groups[^1];
                g.Rows.Add(row);
                groups[^1] = g with { Total = g.Total + e.Amount };
            } else {
                groups.Add(new ExpenseGroup(m, e.Amount, [row]));
            }
        }
        return groups;
    }

    static long Amount(string text, string what, bool optional = false) {
        if (optional && string.IsNullOrWhiteSpace(text)) return 0;
        return Format.ParseAmount(text) is long v ? v : throw new FormException($"Enter {what}, like 18,000.");
    }

    static string? Optional(string s) => string.IsNullOrWhiteSpace(s) ? null : s.Trim();

    /// Builds and checks a new expense the way the dialog asks for it.
    public static Expense MakeExpense(string amount, string description, string vendor, string date, long? sourceId, long? payoutId, string category) {
        if (sourceId is not long sid) throw new FormException("Add a job or a business first.");
        if (Format.ParseAmount(amount) is not long kobo || kobo <= 0) throw new FormException("Enter the amount, like 18,000.");
        var d = description.Trim();
        if (d.Length == 0) throw new FormException("Say what the expense was for.");
        return new Expense(0, sid, date, d, Optional(vendor), kobo, category, payoutId);
    }

    public static Source MakeSource(SourceKind kind, string name, string detail) {
        var n = name.Trim();
        if (n.Length == 0) throw new FormException("Add a name.");
        return new Source(0, kind, n, Optional(detail), false);
    }

    public static Payout MakePayout(long sourceId, string client, string date, string gross, string wht, string note) {
        var c = client.Trim();
        if (c.Length == 0) throw new FormException("Who paid you?");
        return new Payout(0, sourceId, date, c, Optional(note), Amount(gross, "the amount"), Amount(wht, "the WHT", optional: true));
    }

    public static Payslip MakePayslip(long sourceId, int year, string month, string gross, string paye, string pension, string nhf) =>
        new(0, sourceId, year, $"{month.Trim()} {year}", Amount(gross, "the gross pay"), Amount(paye, "the PAYE", optional: true),
            Amount(pension, "the pension", optional: true), Amount(nhf, "the NHF", optional: true), 0);

    public static Relief MakeRelief(int year, ReliefKind kind, string detail, string amount) =>
        new(0, year, kind, detail.Trim(), Amount(amount, "the amount"));

    /// Plain-text summary for the clipboard or a file.
    public static string SummaryText(Summary sum, string name, string currency) {
        var t = sum.Tax;
        string M(long v) => Format.Money(v, currency);
        var lines = new List<string> {
            $"SimpleTax summary · {sum.TaxYear} tax year · {name}", "",
            $"Total income        {M(t.TotalIncome)}",
            $"Reliefs             {M(t.TotalReliefs)}",
            $"Taxable income      {M(t.TaxableIncome)}",
            $"Estimated tax       {M(t.TaxDue)}",
            $"Already deducted    {M(t.TaxAlreadyPaid)}",
            (t.Balance >= 0 ? "Still to pay        " : "Overpaid            ") + M(Math.Abs(t.Balance)), "",
        };
        lines.AddRange(sum.Sources.Select(s => $"{s.Source.Name}: gross {M(s.Gross)}, tax share {M(s.TaxShare)}"));
        if (!t.Verified) lines.AddRange(["", $"Estimate only: the {sum.TaxYear} tax bands are not verified yet."]);
        return string.Join("\n", lines);
    }

    /// Net kept on one payout: what was paid less the costs linked to it.
    public static long PayoutNet(Payout p, IEnumerable<Expense> expenses) =>
        p.GrossAmount - expenses.Where(e => e.PayoutId == p.Id).Sum(e => e.Amount);
}
