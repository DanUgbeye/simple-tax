using Microsoft.UI.Xaml;
using Microsoft.UI.Xaml.Media;
using SimpleTax.Core;
using SimpleTax.Model;
using static SimpleTax.Model.Format;

namespace SimpleTax.UI;

/// The year at a glance: the tax, what's left to pay, and where it comes from.
static class OverviewPage {
    public static UIElement Build(Shell shell) {
        var m = shell.Model;
        var s = m.Session!.Summary(m.Year);
        var t = s.Tax;
        var owe = t.Balance >= 0;

        var hero = Ui.Card(4,
            Ui.Mono($"Estimated tax · {s.TaxYear}"),
            Ui.Amount(t.TaxDue, m.Currency, 44),
            Ui.Quiet($"{Pct(t.EffectiveRate, 1)} effective on {m.Money(t.TotalIncome)} income"),
            Ui.Hairline(),
            Ui.Line("Estimated tax", m.Money(t.TaxDue)),
            Ui.Line("− PAYE and WHT already paid", m.Minus(t.TaxAlreadyPaid)),
            Ui.Hairline(),
            Ui.Line(owe ? "= Still to pay" : "= Overpaid", m.Money(Math.Abs(t.Balance)), strong: true));

        var tiles = Ui.Pair(
            Ui.Card(4, Ui.Mono("Total income"), Ui.Amount(s.TotalGross, m.Currency, 24), Ui.Caption(Plural(s.Sources.Length, "source"))),
            Ui.Card(4, Ui.Mono("Net kept"), Ui.Amount(s.NetAfterTax, m.Currency, 24, Theme.Get<Brush>("AccentTextBrush")), Ui.Caption("after estimated tax")));

        var rows = s.Sources.Select(sy => Ui.Row(Ui.SourceGlyph(sy.Source), sy.Source.Name,
            $"{KindLabel(sy.Source.Kind)} · {Plural(sy.Records, "record")}", m.Money(sy.TaxShare), $"{Pct(sy.Share)} of tax",
            () => m.Push(new Route.SourcePage(sy.Source.Id)))).ToList();
        if (rows.Count == 0) rows.Add(Ui.Row(null, "No income yet", "Add a job or a business under Income."));
        var sources = Ui.Group("By income source", "Where the year's income came from, and its share of the tax.", rows,
            Ui.Action("See all", Ui.IconIncome, () => m.Go(Section.Income)));

        var calc = Ui.Card(0, Ui.Text("How it's worked out", "SubtitleTextBlockStyle"), Ui.VStack(0).Also(p => p.Height = 8),
            Ui.Line("Employment income", m.Money(t.EmploymentGross)),
            Ui.Line("Side income, after costs", m.Money(t.SideIncomeProfit)),
            Ui.Line("Income after costs", m.Money(t.TotalIncome), strong: true),
            Ui.Line("Pension, NHF and NHIS", m.Minus(t.StatutoryDeductions)),
            Ui.Line("Rent relief", m.Minus(t.RentRelief)),
            t.OtherReliefs > 0 ? Ui.Line("Other reliefs", m.Minus(t.OtherReliefs)) : null,
            Ui.Line("Taxable income", m.Money(t.TaxableIncome), strong: true),
            Ui.Hairline(),
            Ui.VStack(0, t.BandCharges.Where(b => b.AmountInBand > 0).Select(b => (UIElement)Ui.Line($"{b.Label} at {Math.Round(b.Rate * 100)}%", m.Money(b.Tax))).ToArray()),
            Ui.Line("Tax due", m.Money(t.TaxDue), strong: true),
            Ui.Line("Already deducted", m.Minus(t.TaxAlreadyPaid)),
            Ui.Line(owe ? "Still to pay" : "Overpaid", m.Money(Math.Abs(t.Balance)), strong: true));

        var checkedOn = t.LastVerified is { } d ? $" · rules checked {LongDate(d)}" : "";
        var body = Ui.VStack(16,
            t.ConfigMissing ? Ui.Banner($"There are no tax rules for {s.TaxYear} yet, so this only totals your records.")
                : !t.Verified ? Ui.Banner("Tax bands not verified yet. Estimates only.") : null,
            Ui.Columns(Ui.VStack(16, hero, tiles, sources), calc),
            Ui.Caption($"{t.Regime} · {Plural(s.RecordCount, "record")}{checkedOn}"));
        return shell.Page("Overview", $"{s.TaxYear} tax year", body, root: true,
            Ui.Action("Add expense", Ui.IconAdd, () => _ = Dialogs.Expense(shell), accent: true));
    }
}

static class Fluent {
    /// Configure something inline: new X().Also(x => ...).
    public static T Also<T>(this T x, Action<T> f) { f(x); return x; }
}
