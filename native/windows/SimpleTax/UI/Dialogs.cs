using Microsoft.UI.Xaml;
using Microsoft.UI.Xaml.Controls;
using Microsoft.UI.Xaml.Input;
using SimpleTax.Core;
using SimpleTax.Model;
using static SimpleTax.Model.Format;

namespace SimpleTax.UI;

/// The forms: new expense, source, payout, payslip and relief. Each checks its fields,
/// lets the core refuse what it won't store, and stays open to show why.
static class Dialogs {
    static bool open;

    static async Task Form(Shell shell, string title, string primary, UIElement content, Func<string?> save) {
        if (open) return; // One dialog at a time.
        open = true;
        var error = new InfoBar { Severity = InfoBarSeverity.Error, IsClosable = false, IsOpen = false };
        var dialog = new ContentDialog {
            XamlRoot = shell.XamlRoot,
            Style = Theme.Style("DefaultContentDialogStyle"),
            Title = title,
            PrimaryButtonText = primary,
            CloseButtonText = "Cancel",
            DefaultButton = ContentDialogButton.Primary,
            Content = new ScrollViewer { Content = Ui.VStack(12, content, error), MinWidth = 420, VerticalScrollBarVisibility = ScrollBarVisibility.Auto },
        };
        dialog.PrimaryButtonClick += (_, e) => {
            string? err;
            try { err = save(); } catch (FormException x) { err = x.Message; }
            if (err != null) {
                e.Cancel = true;
                error.Message = err;
                error.IsOpen = true;
            }
        };
        try { await dialog.ShowAsync(); } finally { open = false; }
    }

    static TextBox Field(string header, string placeholder = "", bool number = false) {
        var t = new TextBox { Header = header, PlaceholderText = placeholder };
        if (number) {
            var s = new InputScope();
            s.Names.Add(new InputScopeName(InputScopeNameValue.Number));
            t.InputScope = s;
        }
        return t;
    }

    static CalendarDatePicker DateField(string header) =>
        new() { Header = header, Date = DateTimeOffset.Now, HorizontalAlignment = HorizontalAlignment.Stretch, IsTodayHighlighted = true };

    static string DateOf(CalendarDatePicker p) => IsoDate(p.Date ?? DateTimeOffset.Now);

    static ComboBox Choice(string header, IEnumerable<string> items, int selected = 0) {
        var c = new ComboBox { Header = header, HorizontalAlignment = HorizontalAlignment.Stretch };
        foreach (var i in items) c.Items.Add(i);
        c.SelectedIndex = c.Items.Count > 0 ? Math.Clamp(selected, 0, c.Items.Count - 1) : -1;
        return c;
    }

    /// Two fields side by side.
    static Grid Pair(FrameworkElement a, FrameworkElement b) => Ui.Pair(a, b);

    static string Symbol(Shell shell) => SimpletaxCoreMethods.AmountParts(0, shell.Model.Currency).Symbol;

    static void Saved(Shell shell, string what, string date) {
        // Show the year the record landed in.
        if (date.Length >= 4 && int.TryParse(date[..4], out var y)) shell.Model.SetYear(y);
        shell.Toast(what);
    }

    public static async Task Expense(Shell shell, long? sourceId = null, long? payoutId = null) {
        var m = shell.Model;
        var session = m.Session!;
        var sources = session.Sources().Where(s => !s.Archived).ToArray();
        if (sources.Length == 0) { shell.Toast("Add a job or a business first.", InfoBarSeverity.Warning); return; }

        var amount = Field($"Amount ({Symbol(shell)})", "18,000", number: true);
        var what = Field("What was it for", "Figma seat");
        var date = DateField("Date");
        var startAt = Array.FindIndex(sources, s => sourceId is long id ? s.Id == id : s.Kind == SourceKind.Freelance);
        var source = Choice("Business or job", sources.Select(s => s.Name), Math.Max(0, startAt));
        var category = Choice("Category", Categories.Select(c => c.Label), Array.FindIndex(Categories, c => c.Key == "software"));
        var payout = Choice("For a payout (optional)", []);
        var vendor = Field("Paid to (optional)", "Namecheap");
        var hint = Ui.Caption("");
        long?[] payoutIds = [];

        void FillPayouts() {
            var s = sources[Math.Max(0, source.SelectedIndex)];
            var list = session.Payouts(null).Where(p => p.SourceId == s.Id).OrderByDescending(p => p.Date, StringComparer.Ordinal).ToArray();
            payout.Items.Clear();
            payout.Items.Add("None, an overhead");
            foreach (var p in list) payout.Items.Add($"{p.Client} · {LongDate(p.Date)} · {m.Money(p.GrossAmount)}");
            payoutIds = [null, .. list.Select(p => (long?)p.Id)];
            payout.SelectedIndex = Math.Max(0, Array.IndexOf(payoutIds, payoutId));
            payout.IsEnabled = list.Length > 0;
            hint.Text = s.Kind == SourceKind.Salaried ? "A job's costs are tracked only: they don't reduce PAYE income." : "Linked to a payout, it's a job cost; otherwise an overhead. Both reduce profit.";
        }
        source.SelectionChanged += (_, _) => FillPayouts();
        FillPayouts();
        amount.Loaded += (_, _) => amount.Focus(FocusState.Programmatic);

        await Form(shell, "New expense", "Save", Ui.VStack(12, Pair(amount, date), what, Pair(source, category), payout, vendor, hint), () => {
            var e = Logic.MakeExpense(amount.Text, what.Text, vendor.Text, DateOf(date), sources[source.SelectedIndex].Id,
                payoutIds.ElementAtOrDefault(payout.SelectedIndex), Categories[Math.Max(0, category.SelectedIndex)].Key);
            var err = m.Write(s => s.SaveExpense(e));
            if (err == null) Saved(shell, $"Saved {m.Money(e.Amount)}", e.Date);
            return err;
        });
    }

    public static async Task Source(Shell shell) {
        var m = shell.Model;
        var kind = new RadioButtons { Header = "Kind", SelectedIndex = 1 };
        kind.Items.Add("Job (salaried)");
        kind.Items.Add("Business or side income");
        var name = Field("Name", "Studio North");
        var detail = Field("What it is (optional)", "Brand and web design");
        name.Loaded += (_, _) => name.Focus(FocusState.Programmatic);
        await Form(shell, "New source", "Add", Ui.VStack(12, kind, name, detail), () => {
            var s = Logic.MakeSource(kind.SelectedIndex == 0 ? SourceKind.Salaried : SourceKind.Freelance, name.Text, detail.Text);
            var err = m.Write(x => x.SaveSource(s));
            if (err == null) shell.Toast($"Added {s.Name}");
            return err;
        });
    }

    public static async Task Payout(Shell shell, Source source) {
        var m = shell.Model;
        var client = Field("Client", "Studio North");
        var date = DateField("Date paid");
        var gross = Field($"Amount received ({Symbol(shell)})", "250,000", number: true);
        var wht = Field("WHT deducted (optional)", "0", number: true);
        var note = Field("For (optional)", "Brand refresh");
        client.Loaded += (_, _) => client.Focus(FocusState.Programmatic);
        await Form(shell, $"Record payout · {source.Name}", "Save", Ui.VStack(12, Pair(client, date), Pair(gross, wht), note), () => {
            var p = Logic.MakePayout(source.Id, client.Text, DateOf(date), gross.Text, wht.Text, note.Text);
            var err = m.Write(x => x.SavePayout(p));
            if (err == null) Saved(shell, $"Saved {m.Money(p.GrossAmount)} from {p.Client}", p.Date);
            return err;
        });
    }

    public static async Task Payslip(Shell shell, Source source) {
        var m = shell.Model;
        var month = Choice("Month", Months, DateTime.Now.Month - 1);
        var gross = Field($"Gross pay ({Symbol(shell)})", "900,000", number: true);
        var paye = Field("PAYE deducted", "0", number: true);
        var pension = Field("Pension (optional)", "0", number: true);
        var nhf = Field("NHF (optional)", "0", number: true);
        await Form(shell, $"Add payslip · {source.Name}", "Save", Ui.VStack(12, month, Pair(gross, paye), Pair(pension, nhf), Ui.Caption($"For the {m.Year} tax year.")), () => {
            var p = Logic.MakePayslip(source.Id, m.Year, Months[Math.Max(0, month.SelectedIndex)], gross.Text, paye.Text, pension.Text, nhf.Text);
            var err = m.Write(x => x.SavePayslip(p));
            if (err == null) shell.Toast($"Saved {p.PeriodLabel}");
            return err;
        });
    }

    public static async Task Relief(Shell shell, ReliefKind start) {
        var m = shell.Model;
        var kind = Choice("Relief", ReliefKinds.Select(ReliefLabel), Array.IndexOf(ReliefKinds, start));
        var detail = Field("Details");
        var amount = Field("", "", number: true);
        var hint = Ui.Caption("");
        void Update() {
            var k = ReliefKinds[Math.Max(0, kind.SelectedIndex)];
            detail.PlaceholderText = k == ReliefKind.Rent ? "Flat in Yaba" : "Policy or account";
            amount.Header = k == ReliefKind.Rent ? $"Annual rent paid ({Symbol(shell)})" : $"Amount for the year ({Symbol(shell)})";
            hint.Text = ReliefHint(k);
        }
        kind.SelectionChanged += (_, _) => Update();
        Update();
        await Form(shell, $"Claim a relief · {m.Year}", "Claim", Ui.VStack(12, kind, hint, detail, amount), () => {
            var r = Logic.MakeRelief(m.Year, ReliefKinds[Math.Max(0, kind.SelectedIndex)], detail.Text, amount.Text);
            var err = m.Write(x => x.SaveRelief(r));
            if (err == null) shell.Toast($"Claimed {ReliefLabel(r.Kind).ToLowerInvariant()}");
            return err;
        });
    }
}
