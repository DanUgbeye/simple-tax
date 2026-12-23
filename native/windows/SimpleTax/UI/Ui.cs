using Microsoft.UI.Text;
using Microsoft.UI.Xaml;
using Microsoft.UI.Xaml.Controls;
using Microsoft.UI.Xaml.Media;
using Microsoft.UI.Xaml.Shapes;
using SimpleTax.Core;
using SimpleTax.Model;

namespace SimpleTax.UI;

/// Small builders for the pages, so each page reads top to bottom.
static class Ui {
    // Segoe Fluent Icons.
    public const string IconOverview = "\uF0E2", IconIncome = "\uE8C7", IconExpenses = "\uE8A5", IconReliefs = "\uEA18",
        IconReports = "\uE9F9", IconLock = "\uE72E", IconAdd = "\uE710", IconCopy = "\uE8C8", IconSave = "\uE74E",
        IconWork = "\uE821", IconBrush = "\uE790", IconBook = "\uE82D", IconHome = "\uE80F", IconHeart = "\uEB51",
        IconBank = "\uE825", IconHealth = "\uE95E", IconChevron = "\uE76C", IconDocument = "\uE8A5", IconPeople = "\uE716",
        IconTimer = "\uE916", IconScale = "\uE9D2", IconData = "\uE1D3";

    public static TextBlock Text(string text, string? style = null, bool wrap = true) {
        var t = new TextBlock { Text = text, TextWrapping = wrap ? TextWrapping.Wrap : TextWrapping.NoWrap, TextTrimming = TextTrimming.CharacterEllipsis };
        if (style != null) t.Style = Theme.Style(style);
        return t;
    }

    public static TextBlock Quiet(string text) => Text(text, "Quiet");
    public static TextBlock Caption(string text) => Text(text, "Caption");
    public static TextBlock Mono(string text) => Text(text.ToUpperInvariant(), "Mono", wrap: false);
    public static TextBlock Strong(string text) => Text(text, "BodyStrongTextBlockStyle");

    public static StackPanel VStack(double spacing, params UIElement?[] children) {
        var p = new StackPanel { Spacing = spacing };
        foreach (var c in children) if (c != null) p.Children.Add(c);
        return p;
    }

    public static StackPanel HStack(double spacing, params UIElement?[] children) {
        var p = new StackPanel { Orientation = Orientation.Horizontal, Spacing = spacing };
        foreach (var c in children) if (c != null) p.Children.Add(c);
        return p;
    }

    public static Border Card(UIElement child, string style = "Card") => new() { Style = Theme.Style(style), Child = child };
    public static Border Card(double spacing, params UIElement?[] children) => Card(VStack(spacing, children));

    public static Rectangle Hairline() => new() { Style = Theme.Style("Hairline"), Margin = new Thickness(0, 6, 0, 6) };

    public static FontIcon Icon(string glyph, double size = 16) => new() { Glyph = glyph, FontSize = size };

    /// A label on the left, a figure on the right.
    public static Grid Line(string label, string value, bool strong = false) {
        var g = new Grid { Margin = new Thickness(0, 3, 0, 3), ColumnSpacing = 16 };
        g.ColumnDefinitions.Add(new ColumnDefinition { Width = new GridLength(1, GridUnitType.Star) });
        g.ColumnDefinitions.Add(new ColumnDefinition { Width = GridLength.Auto });
        var l = strong ? Strong(label) : Quiet(label);
        var v = strong ? Strong(value) : Text(value);
        v.HorizontalAlignment = HorizontalAlignment.Right;
        Grid.SetColumn(v, 1);
        g.Children.Add(l);
        g.Children.Add(v);
        return g;
    }

    /// A big amount: "₦1,408,560" with ".00" quieter.
    public static StackPanel Amount(long minor, string currency, double size = 40, Brush? color = null) {
        var p = SimpletaxCoreMethods.AmountParts(minor, currency);
        var whole = new TextBlock { Text = (p.Negative ? "−" : "") + p.Symbol + p.Whole, FontSize = size, FontWeight = FontWeights.SemiBold };
        if (color != null) whole.Foreground = color;
        var frac = new TextBlock { Text = "." + p.Fraction, FontSize = size * 0.5, FontWeight = FontWeights.SemiBold, VerticalAlignment = VerticalAlignment.Bottom, Margin = new Thickness(0, 0, 0, size * 0.12), Foreground = Theme.Get<Brush>("TextFillColorTertiaryBrush") };
        return HStack(1, whole, frac);
    }

    /// A tinted square with an icon, for list rows.
    public static Border Badge(string glyph, bool accent = true) => new() {
        Width = 36, Height = 36, CornerRadius = new CornerRadius(8),
        Background = Theme.Get<Brush>(accent ? "AccentTintBrush" : "SubtleFillColorSecondaryBrush"),
        Child = new FontIcon { Glyph = glyph, FontSize = 16, Foreground = Theme.Get<Brush>(accent ? "AccentTextBrush" : "TextFillColorSecondaryBrush") },
    };

    /// One row in a list card: optional badge, title and subtitle, a value and a note on the right.
    public static UIElement Row(string? glyph, string title, string subtitle, string value = "", string note = "", Action? open = null) {
        var g = new Grid { ColumnSpacing = 14, MinHeight = 44 };
        g.ColumnDefinitions.Add(new ColumnDefinition { Width = GridLength.Auto });
        g.ColumnDefinitions.Add(new ColumnDefinition { Width = new GridLength(1, GridUnitType.Star) });
        g.ColumnDefinitions.Add(new ColumnDefinition { Width = GridLength.Auto });
        g.ColumnDefinitions.Add(new ColumnDefinition { Width = GridLength.Auto });
        if (glyph != null) g.Children.Add(Badge(glyph));
        var texts = VStack(1, Strong(title), subtitle.Length > 0 ? Caption(subtitle) : null);
        texts.VerticalAlignment = VerticalAlignment.Center;
        Grid.SetColumn(texts, 1);
        g.Children.Add(texts);
        if (value.Length > 0 || note.Length > 0) {
            var right = VStack(1, value.Length > 0 ? Strong(value) : null, note.Length > 0 ? Caption(note) : null);
            right.VerticalAlignment = VerticalAlignment.Center;
            foreach (var c in right.Children) ((FrameworkElement)c).HorizontalAlignment = HorizontalAlignment.Right;
            Grid.SetColumn(right, 2);
            g.Children.Add(right);
        }
        if (open == null) {
            g.Padding = new Thickness(12, 10, 12, 10);
            return g;
        }
        var chevron = new FontIcon { Glyph = IconChevron, FontSize = 12, Foreground = Theme.Get<Brush>("TextFillColorTertiaryBrush"), VerticalAlignment = VerticalAlignment.Center };
        Grid.SetColumn(chevron, 3);
        g.Children.Add(chevron);
        var b = new Button { Style = Theme.Style("RowButton"), Content = g };
        b.Click += (_, _) => open();
        AutomationName(b, title);
        return b;
    }

    public static void AutomationName(DependencyObject o, string name) =>
        Microsoft.UI.Xaml.Automation.AutomationProperties.SetName(o, name);

    /// A titled list: a small heading, then rows in one card.
    public static StackPanel Group(string title, string? description, IEnumerable<UIElement> rows, UIElement? trailing = null) {
        var list = new StackPanel();
        foreach (var r in rows) {
            if (list.Children.Count > 0) list.Children.Add(new Rectangle { Style = Theme.Style("Hairline"), Margin = new Thickness(12, 0, 12, 0) });
            list.Children.Add(r);
        }
        var head = new Grid { Margin = new Thickness(4, 8, 4, 0) };
        head.ColumnDefinitions.Add(new ColumnDefinition { Width = new GridLength(1, GridUnitType.Star) });
        head.ColumnDefinitions.Add(new ColumnDefinition { Width = GridLength.Auto });
        head.Children.Add(VStack(2, Text(title, "BodyStrongTextBlockStyle"), description is { Length: > 0 } ? Caption(description) : null));
        if (trailing != null) {
            Grid.SetColumn((FrameworkElement)trailing, 1);
            ((FrameworkElement)trailing).VerticalAlignment = VerticalAlignment.Bottom;
            head.Children.Add(trailing);
        }
        return VStack(8, head, list.Children.Count > 0 ? Card(list, "ListCard") : null);
    }

    public static InfoBar Banner(string text, InfoBarSeverity severity = InfoBarSeverity.Warning) =>
        new() { Message = text, Severity = severity, IsOpen = true, IsClosable = false };

    public static Button Action(string text, string glyph, Action click, bool accent = false) {
        var b = new Button { Content = HStack(8, Icon(glyph, 14), new TextBlock { Text = text }) };
        if (accent) b.Style = Theme.Style("AccentButtonStyle");
        b.Click += (_, _) => click();
        AutomationName(b, text);
        return b;
    }

    /// Left and right columns side by side when there's room, stacked when there isn't.
    public static Grid Columns(UIElement left, UIElement right, double breakpoint = 920) {
        var g = new Grid { ColumnSpacing = 16, RowSpacing = 16 };
        g.ColumnDefinitions.Add(new ColumnDefinition { Width = new GridLength(3, GridUnitType.Star) });
        g.ColumnDefinitions.Add(new ColumnDefinition { Width = new GridLength(2, GridUnitType.Star) });
        g.RowDefinitions.Add(new RowDefinition { Height = GridLength.Auto });
        g.RowDefinitions.Add(new RowDefinition { Height = GridLength.Auto });
        g.Children.Add(left);
        g.Children.Add(right);
        ((FrameworkElement)right).VerticalAlignment = VerticalAlignment.Top;
        void Layout(double width) {
            var wide = width >= breakpoint;
            Grid.SetColumnSpan((FrameworkElement)left, wide ? 1 : 2);
            Grid.SetColumn((FrameworkElement)right, wide ? 1 : 0);
            Grid.SetColumnSpan((FrameworkElement)right, wide ? 1 : 2);
            Grid.SetRow((FrameworkElement)right, wide ? 0 : 1);
        }
        g.SizeChanged += (_, e) => Layout(e.NewSize.Width);
        Layout(breakpoint);
        return g;
    }

    /// Two equal tiles in a row.
    public static Grid Pair(UIElement a, UIElement b) {
        var g = new Grid { ColumnSpacing = 16 };
        g.ColumnDefinitions.Add(new ColumnDefinition { Width = new GridLength(1, GridUnitType.Star) });
        g.ColumnDefinitions.Add(new ColumnDefinition { Width = new GridLength(1, GridUnitType.Star) });
        Grid.SetColumn((FrameworkElement)b, 1);
        g.Children.Add(a);
        g.Children.Add(b);
        return g;
    }

    public static UIElement Empty(string glyph, string title, string text) {
        var p = VStack(8, Icon(glyph, 32), Text(title, "SubtitleTextBlockStyle"), Quiet(text));
        p.HorizontalAlignment = HorizontalAlignment.Center;
        p.Padding = new Thickness(24, 48, 24, 48);
        foreach (var c in p.Children) ((FrameworkElement)c).HorizontalAlignment = HorizontalAlignment.Center;
        ((TextBlock)p.Children[2]).TextAlignment = TextAlignment.Center;
        return p;
    }

    /// The app mark: a dark rounded square with an "S" and a blue dot.
    public static UIElement Mark(double size = 64) {
        var g = new Grid { Width = size, Height = size };
        g.Children.Add(new Border { CornerRadius = new CornerRadius(size * 0.25), Background = Theme.Get<Brush>("MarkBrush") });
        g.Children.Add(new TextBlock { Text = "S", FontSize = size * 0.5, FontWeight = FontWeights.Bold, Foreground = new SolidColorBrush(Microsoft.UI.Colors.White), HorizontalAlignment = HorizontalAlignment.Center, VerticalAlignment = VerticalAlignment.Center });
        g.Children.Add(new Ellipse { Width = size * 0.11, Height = size * 0.11, Fill = Theme.Get<Brush>("AccentFillColorDefaultBrush"), HorizontalAlignment = HorizontalAlignment.Right, VerticalAlignment = VerticalAlignment.Bottom, Margin = new Thickness(0, 0, size * 0.2, size * 0.24) });
        return g;
    }

    public static string SourceGlyph(Source s) =>
        s.Kind == SourceKind.Salaried ? IconWork : s.Name.Contains("tutor", StringComparison.OrdinalIgnoreCase) ? IconBook : IconBrush;

    public static string ReliefGlyph(ReliefKind k) => k switch {
        ReliefKind.Rent or ReliefKind.MortgageInterest => IconHome,
        ReliefKind.LifeAssurance => IconHeart,
        ReliefKind.Pension => IconIncome,
        ReliefKind.Nhf => IconBank,
        _ => IconHealth,
    };

    public static string CategoryGlyph(string c) => c switch {
        "subcontractor" => "\uE943",
        "materials" => "\uE7B8",
        "software" => "\uE74C",
        "equipment" => "\uE7F8",
        "travel" => "\uE804",
        "internet & phone" => "\uE701",
        "professional fees" => IconWork,
        "bank charges" => IconBank,
        _ => IconDocument,
    };
}
