using Microsoft.UI.Xaml;
using SimpleTax.Core;
using static SimpleTax.Model.Format;

namespace SimpleTax.UI;

/// What's taken off income before tax: the automatic deductions and what's been claimed.
static class ReliefsPage {
    public static UIElement Build(Shell shell) {
        var m = shell.Model;
        var session = m.Session!;
        var t = session.Summary(m.Year).Tax;
        var reliefs = session.Reliefs(m.Year);

        var head = Ui.Card(4,
            Ui.Mono($"Reliefs · {m.Year}"),
            Ui.Amount(t.TotalReliefs, m.Currency, 40),
            Ui.Quiet("taken off your income before tax is worked out"),
            Ui.Hairline(),
            Ui.Line("Pension, NHF and NHIS", m.Money(t.StatutoryDeductions)),
            Ui.Line("Rent relief", m.Money(t.RentRelief)),
            Ui.Line("Other reliefs", m.Money(t.OtherReliefs)),
            Ui.Line("Total", m.Money(t.TotalReliefs), strong: true));

        var claimed = reliefs.Select(r => Ui.Row(Ui.ReliefGlyph(r.Kind),
            r.Kind == ReliefKind.Rent ? "Rent paid" : ReliefLabel(r.Kind), r.Detail, m.Money(r.Amount),
            r.Kind == ReliefKind.Rent ? $"Relief {m.Money(t.RentRelief)}" : "")).ToList();
        if (claimed.Count == 0) claimed.Add(Ui.Row(null, "No reliefs this year", "Rent, life assurance and mortgage interest can lower your tax."));

        var claim = ReliefKinds.Select(k => Ui.Row(Ui.ReliefGlyph(k), ReliefLabel(k), ReliefHint(k), open: () => _ = Dialogs.Relief(shell, k)));

        var body = Ui.VStack(16, head,
            Ui.Columns(
                Ui.Group("What you've claimed", "Rent relief is a share of the rent you paid, up to a cap.", claimed),
                Ui.Group("Claim a relief", "Each one lowers your taxable income.", claim)));
        return shell.Page("Reliefs", $"{m.Year} tax year", body, root: true,
            Ui.Action("Claim a relief", Ui.IconAdd, () => _ = Dialogs.Relief(shell, ReliefKind.Rent), accent: true));
    }
}
