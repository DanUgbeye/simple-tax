using Microsoft.UI.Xaml;
using Microsoft.UI.Xaml.Controls;
using SimpleTax.Model;
using static SimpleTax.Model.Format;

namespace SimpleTax.UI;

/// Every cost in the year: searched, filtered, grouped by month.
static class ExpensesPage {
    public static UIElement Build(Shell shell) {
        var m = shell.Model;
        var session = m.Session!;
        var expenses = session.Expenses(m.Year);
        var sources = session.Sources();
        var payouts = session.Payouts(null);
        var total = expenses.Sum(e => e.Amount);

        var head = Ui.Card(4,
            Ui.Mono($"Costs · {m.Year}"),
            Ui.Amount(total, m.Currency, 40),
            Ui.Quiet($"{Plural(expenses.Length, "expense")}. A business's costs reduce its taxable profit."));

        var filters = new SelectorBar();
        foreach (var f in Enum.GetValues<ExpenseFilter>()) {
            var item = new SelectorBarItem { Text = Logic.FilterLabel(f), Tag = f.ToString() };
            filters.Items.Add(item);
            if (f == shell.ExpenseFilter) filters.SelectedItem = item;
        }
        var search = new AutoSuggestBox { PlaceholderText = "Search description, vendor or source", QueryIcon = new SymbolIcon(Symbol.Find), Text = shell.ExpenseQuery, MinWidth = 280, VerticalAlignment = VerticalAlignment.Center };
        Ui.AutomationName(search, "Search expenses");
        var bar = new Grid { ColumnSpacing = 16 };
        bar.ColumnDefinitions.Add(new ColumnDefinition { Width = new GridLength(1, GridUnitType.Star) });
        bar.ColumnDefinitions.Add(new ColumnDefinition { Width = GridLength.Auto });
        bar.Children.Add(filters);
        Grid.SetColumn(search, 1);
        bar.Children.Add(search);

        // Only the list is rebuilt while searching, so the search box keeps focus.
        var list = Ui.VStack(16);
        void Fill() {
            list.Children.Clear();
            var groups = Logic.ExpenseGroups(expenses, sources, payouts, shell.ExpenseFilter, shell.ExpenseQuery);
            foreach (var g in groups) {
                list.Children.Add(Ui.Group(g.Month, null, g.Rows.Select(r => Ui.Row(
                    Ui.CategoryGlyph(r.Expense.Category), r.Expense.Description,
                    string.Join(" · ", new[] { ShortDate(r.Expense.Date), r.Source, r.Expense.Vendor, CategoryLabel(r.Expense.Category) }.Where(x => !string.IsNullOrEmpty(x))),
                    m.Money(r.Expense.Amount), r.How)),
                    Ui.Text(m.Money(g.Total), "Caption", wrap: false)));
            }
            if (groups.Count == 0)
                list.Children.Add(expenses.Length == 0
                    ? Ui.Empty(Ui.IconExpenses, "No expenses this year", "Add what you spend to run a business. Ctrl+N works anywhere.")
                    : Ui.Empty("\uE721", "Nothing matches", "Try another word or filter."));
        }
        filters.SelectionChanged += (_, _) => {
            if (filters.SelectedItem?.Tag is string t && Enum.TryParse<ExpenseFilter>(t, out var f)) shell.ExpenseFilter = f;
            Fill();
        };
        search.TextChanged += (_, e) => {
            if (e.Reason != AutoSuggestionBoxTextChangeReason.UserInput) return;
            shell.ExpenseQuery = search.Text;
            Fill();
        };
        Fill();

        return shell.Page("Expenses", $"{m.Year} tax year", Ui.VStack(16, head, bar, list), root: true,
            Ui.Action("Add expense", Ui.IconAdd, () => _ = Dialogs.Expense(shell), accent: true).Also(b => ToolTipService.SetToolTip(b, "Add expense (Ctrl+N)")));
    }
}
