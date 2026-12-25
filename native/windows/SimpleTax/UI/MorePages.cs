using Microsoft.UI.Xaml;
using Microsoft.UI.Xaml.Controls;
using SimpleTax.Core;
using SimpleTax.Model;
using Windows.ApplicationModel.DataTransfer;
using static SimpleTax.Model.Format;

namespace SimpleTax.UI;

/// A year's summary to copy or save.
static class ReportsPage {
    public static UIElement Build(Shell shell) {
        var m = shell.Model;
        var session = m.Session!;
        var sum = session.Summary(m.Year);
        var t = sum.Tax;
        var name = session.Profile().Name;
        var text = Logic.SummaryText(sum, name, m.Currency);

        void Copy() {
            var data = new DataPackage();
            data.SetText(text);
            Clipboard.SetContent(data);
            shell.Toast("Summary copied");
        }

        async Task Save() {
            var picker = new Microsoft.Windows.Storage.Pickers.FileSavePicker(shell.Window.AppWindow.Id) {
                SuggestedFileName = $"SimpleTax {sum.TaxYear}",
            };
            picker.FileTypeChoices.Add("Text", [".txt"]);
            var file = await picker.PickSaveFileAsync();
            if (file == null) return;
            try {
                await File.WriteAllTextAsync(file.Path, text);
                shell.Toast($"Saved {Path.GetFileName(file.Path)}");
            } catch (Exception e) {
                shell.Toast(e.Message, InfoBarSeverity.Error);
            }
        }

        var top = new Grid { ColumnSpacing = 14 };
        top.ColumnDefinitions.Add(new ColumnDefinition { Width = GridLength.Auto });
        top.ColumnDefinitions.Add(new ColumnDefinition { Width = new GridLength(1, GridUnitType.Star) });
        top.Children.Add(Ui.Badge(Ui.IconReports));
        var titles = Ui.VStack(2, Ui.Strong($"Tax summary · {sum.TaxYear}"), Ui.Caption("All sources · made on this PC"));
        Grid.SetColumn(titles, 1);
        top.Children.Add(titles);

        var card = Ui.Card(12, top,
            Ui.HStack(8, Ui.Action("Copy summary", Ui.IconCopy, Copy, accent: true), Ui.Action("Save as text…", Ui.IconSave, () => _ = Save())));
        var lines = Ui.Card(0,
            Ui.Mono("In this report"), Ui.VStack(0).Also(p => p.Height = 8),
            Ui.Line("Income after costs", m.Money(t.TotalIncome)),
            Ui.Line("Reliefs", m.Minus(t.TotalReliefs)),
            Ui.Line("Taxable income", m.Money(t.TaxableIncome), strong: true),
            Ui.Line("Estimated tax", m.Money(t.TaxDue)),
            Ui.Line("Already deducted", m.Minus(t.TaxAlreadyPaid)),
            Ui.Line(t.Balance >= 0 ? "Still to pay" : "Overpaid", m.Money(Math.Abs(t.Balance)), strong: true));
        var preview = new TextBlock { Text = text, Margin = new Thickness(16, 12, 16, 12), FontFamily = new Microsoft.UI.Xaml.Media.FontFamily("Cascadia Mono, Consolas"), FontSize = 12, IsTextSelectionEnabled = true, TextWrapping = TextWrapping.Wrap };

        var body = Ui.VStack(16, Ui.Columns(Ui.VStack(16, card, lines), Ui.Group("Preview", null, [preview])),
            Ui.Caption("Reports never leave this PC. Copy or save one when you choose."));
        return shell.Page("Reports", $"{sum.TaxYear} tax year", body, root: true);
    }
}

/// The profile, locking and the data on this PC.
static class SettingsPage {
    public static UIElement Build(Shell shell) {
        var m = shell.Model;
        var session = m.Session!;
        var profile = session.Profile();
        var sum = session.Summary(m.Year);

        var who = Ui.HStack(16,
            new PersonPicture { DisplayName = profile.Name, Initials = Initials(profile.Name), Width = 56, Height = 56 },
            Ui.VStack(2, Ui.Text(profile.Name, "SubtitleTextBlockStyle"),
                Ui.Quiet($"Personal · {profile.Currency} ({SimpletaxCoreMethods.AmountParts(0, profile.Currency).Symbol})")).Also(p => p.VerticalAlignment = VerticalAlignment.Center));

        var tag = new Border {
            CornerRadius = new CornerRadius(4), Padding = new Thickness(8, 2, 8, 2),
            Background = Theme.Get<Microsoft.UI.Xaml.Media.Brush>(sum.Tax.Verified ? "SystemFillColorSuccessBackgroundBrush" : "WarningTintBrush"),
            Child = Ui.Text(sum.Tax.Verified ? "Verified" : "Not verified", "Caption", wrap: false).Also(t => t.Foreground = Theme.Get<Microsoft.UI.Xaml.Media.Brush>(sum.Tax.Verified ? "SystemFillColorSuccessBrush" : "WarningTextBrush")),
        };

        UIElement Setting(string glyph, string title, string sub, UIElement right) {
            var g = new Grid { ColumnSpacing = 14, Padding = new Thickness(12, 10, 12, 10), MinHeight = 52 };
            g.ColumnDefinitions.Add(new ColumnDefinition { Width = GridLength.Auto });
            g.ColumnDefinitions.Add(new ColumnDefinition { Width = new GridLength(1, GridUnitType.Star) });
            g.ColumnDefinitions.Add(new ColumnDefinition { Width = GridLength.Auto });
            g.Children.Add(Ui.Badge(glyph, accent: false));
            var texts = Ui.VStack(1, Ui.Strong(title), sub.Length > 0 ? Ui.Caption(sub) : null);
            texts.VerticalAlignment = VerticalAlignment.Center;
            Grid.SetColumn(texts, 1);
            g.Children.Add(texts);
            ((FrameworkElement)right).VerticalAlignment = VerticalAlignment.Center;
            Grid.SetColumn((FrameworkElement)right, 2);
            g.Children.Add(right);
            return g;
        }

        var body = Ui.VStack(16,
            Ui.Card(who),
            Ui.Group("Security", "Your records are encrypted on this PC with your passcode.", [
                Setting(Ui.IconLock, "Lock now", "Ctrl+L", Ui.Action("Lock", Ui.IconLock, m.Lock)),
                Setting(Ui.IconTimer, "Auto-lock", "When you've been away from the window", Ui.Text("After 5 min", "Quiet", wrap: false)),
            ]),
            Ui.Group("Data", sum.Tax.Regime, [
                Setting(Ui.IconScale, $"Tax bands {m.Year}", sum.Tax.LastVerified is { } d ? $"Checked {LongDate(d)}" : "", tag),
                Setting(Ui.IconData, "Records", "Stored in your local app data folder", Ui.Text(sum.RecordCount.ToString(), "Quiet", wrap: false)),
                Setting(Ui.IconPeople, "Switch profile", "Locks this one first", Ui.Action("Switch", Ui.IconPeople, m.Lock)),
            ]),
            Ui.Caption("SimpleTax 0.3.0 · native Windows app on the shared Rust core"));
        return shell.Page("Settings", "", body, root: true);
    }
}
