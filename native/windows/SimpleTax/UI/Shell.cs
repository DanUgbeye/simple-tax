using Microsoft.UI.Composition.SystemBackdrops;
using Microsoft.UI.Dispatching;
using Microsoft.UI.Input;
using Microsoft.UI.Xaml;
using Microsoft.UI.Xaml.Controls;
using Microsoft.UI.Xaml.Input;
using Microsoft.UI.Xaml.Media;
using SimpleTax.Model;
using Windows.Graphics;
using Windows.System;

namespace SimpleTax.UI;

/// The window: a title bar, then the lock screen or the sidebar and the open page.
sealed partial class Shell {
    public Window Window { get; }
    readonly AppModel? model;
    readonly Grid body = new();
    readonly InfoBar toast = new() { IsClosable = false, Severity = InfoBarSeverity.Success, HorizontalAlignment = HorizontalAlignment.Center, VerticalAlignment = VerticalAlignment.Bottom, Margin = new Thickness(0, 0, 0, 24), MaxWidth = 480 };
    readonly Microsoft.UI.Dispatching.DispatcherQueueTimer toastTimer;
    NavigationView? nav;
    DateTime? awaySince;
    static readonly TimeSpan AutoLock = TimeSpan.FromMinutes(5);

    // Kept while the app runs, so a year change or a save doesn't reset them.
    internal ExpenseFilter ExpenseFilter = ExpenseFilter.All;
    internal string ExpenseQuery = "";

    public Shell(AppModel? model, string? failure) {
        this.model = model;
        Window = new Window { Title = "SimpleTax", ExtendsContentIntoTitleBar = true };
        // Mica needs Windows 11; elsewhere the window gets a plain background below.
        var mica = MicaController.IsSupported();
        if (mica) Window.SystemBackdrop = new MicaBackdrop();
        Window.AppWindow.SetIcon(Path.Combine(AppContext.BaseDirectory, "SimpleTax.ico"));
        // Centred, and never bigger than the screen.
        var screen = Microsoft.UI.Windowing.DisplayArea.GetFromWindowId(Window.AppWindow.Id, Microsoft.UI.Windowing.DisplayAreaFallback.Nearest).WorkArea;
        int width = Math.Min(1240, screen.Width), height = Math.Min(860, screen.Height);
        Window.AppWindow.MoveAndResize(new RectInt32(screen.X + (screen.Width - width) / 2, screen.Y + (screen.Height - height) / 2, width, height));
        Window.AppWindow.TitleBar.PreferredHeightOption = Microsoft.UI.Windowing.TitleBarHeightOption.Tall;

        var titleBar = Ui.HStack(12, Ui.Mark(18), Ui.Text("SimpleTax", "CaptionTextBlockStyle", wrap: false));
        titleBar.Height = 48;
        titleBar.Padding = new Thickness(16, 0, 0, 0);
        foreach (var c in titleBar.Children) ((FrameworkElement)c).VerticalAlignment = VerticalAlignment.Center;

        var root = new Grid();
        root.RowDefinitions.Add(new RowDefinition { Height = GridLength.Auto });
        root.RowDefinitions.Add(new RowDefinition { Height = new GridLength(1, GridUnitType.Star) });
        root.Children.Add(titleBar);
        Grid.SetRow(body, 1);
        root.Children.Add(body);
        Grid.SetRow(toast, 1);
        root.Children.Add(toast);
        if (!mica) root.Style = Theme.Get<Style>("PlainWindow");
        Window.Content = root;
        Window.SetTitleBar(titleBar);

        toastTimer = Window.DispatcherQueue.CreateTimer();
        toastTimer.Interval = TimeSpan.FromSeconds(3);
        toastTimer.Tick += (t, _) => { toast.IsOpen = false; t.Stop(); };

        if (model == null) {
            body.Children.Add(Ui.Empty("\uE7BA", "Can't open your records", failure ?? ""));
            return;
        }
        model.SessionChanged += Show;
        model.Changed += Render;
        Keys(root);
        // Auto-lock after five minutes away from the window.
        Window.Activated += (_, e) => {
            if (e.WindowActivationState == WindowActivationState.Deactivated) {
                awaySince ??= DateTime.UtcNow;
            } else {
                if (awaySince is { } t && DateTime.UtcNow - t > AutoLock && model.Session != null) model.Lock();
                awaySince = null;
            }
        };
        Window.Closed += (_, _) => {
            model.SessionChanged -= Show;
            model.Changed -= Render;
            model.Lock();
        };
        // Brushes picked in code follow the theme on the next build of the page.
        root.ActualThemeChanged += (_, _) => Render();
        Show();
    }

    internal AppModel Model => model!;
    internal XamlRoot XamlRoot => Window.Content.XamlRoot;

    public void Toast(string text, InfoBarSeverity severity = InfoBarSeverity.Success) {
        toast.Message = text;
        toast.Severity = severity;
        toast.IsOpen = true;
        toastTimer.Stop();
        toastTimer.Start();
    }

    internal void SetBody(UIElement e) {
        body.Children.Clear();
        body.Children.Add(e);
    }

    /// The lock screen, or the app once a profile is open.
    void Show() {
        body.Children.Clear();
        nav = null;
        if (Model.Session == null) {
            body.Children.Add(LockScreen.Build(this));
            return;
        }
        nav = new NavigationView {
            PaneDisplayMode = NavigationViewPaneDisplayMode.Auto,
            IsBackButtonVisible = NavigationViewBackButtonVisible.Auto,
            IsSettingsVisible = true,
            OpenPaneLength = 260,
            CompactModeThresholdWidth = 640,
            ExpandedModeThresholdWidth = 1000,
        };
        foreach (var (section, title, glyph) in Sections)
            nav.MenuItems.Add(new NavigationViewItem { Content = title, Icon = Ui.Icon(glyph), Tag = section.ToString() });
        nav.FooterMenuItems.Add(new NavigationViewItem { Content = "Lock", Icon = Ui.Icon(Ui.IconLock), Tag = "lock", SelectsOnInvoked = false });
        nav.ItemInvoked += (_, e) => {
            if (e.IsSettingsInvoked) { Model.Go(Section.Settings); return; }
            var tag = e.InvokedItemContainer?.Tag as string;
            if (tag == "lock") Model.Lock();
            else if (Enum.TryParse<Section>(tag, out var s)) Model.Go(s);
        };
        nav.BackRequested += (_, _) => Model.Back();
        body.Children.Add(nav);
        Render();
    }

    static readonly (Section, string, string)[] Sections = [
        (Section.Overview, "Overview", Ui.IconOverview),
        (Section.Income, "Income", Ui.IconIncome),
        (Section.Expenses, "Expenses", Ui.IconExpenses),
        (Section.Reliefs, "Reliefs", Ui.IconReliefs),
        (Section.Reports, "Reports", Ui.IconReports),
    ];

    /// Builds the open page from the core. Pages are cheap to make, so every change rebuilds.
    void Render() {
        if (nav == null || Model.Session == null) return;
        nav.IsBackEnabled = Model.Stack.Count > 0;
        var selected = Model.Section == Section.Settings ? nav.SettingsItem
            : nav.MenuItems.OfType<NavigationViewItem>().FirstOrDefault(i => (string)i.Tag == Model.Section.ToString());
        if (!ReferenceEquals(nav.SelectedItem, selected)) nav.SelectedItem = selected;
        UIElement page;
        try {
            page = Model.Stack.LastOrDefault() switch {
                Route.SourcePage r => IncomePages.Source(this, r.Id),
                Route.PayoutPage r => IncomePages.Payout(this, r.Id),
                _ => Model.Section switch {
                    Section.Income => IncomePages.Income(this),
                    Section.Expenses => ExpensesPage.Build(this),
                    Section.Reliefs => ReliefsPage.Build(this),
                    Section.Reports => ReportsPage.Build(this),
                    Section.Settings => SettingsPage.Build(this),
                    _ => OverviewPage.Build(this),
                },
            };
        } catch (Exception e) {
            page = Page("Couldn't load this", "", Ui.Empty("\uE7BA", "Couldn't load this", Format.Message(e)), root: true);
        }
        nav.Content = page;
    }

    /// Page chrome: title, subtitle and actions over a scrolling column.
    internal UIElement Page(string title, string subtitle, UIElement content, bool root, params UIElement[] actions) {
        var head = new Grid { Padding = new Thickness(36, 20, 36, 16), ColumnSpacing = 16 };
        head.ColumnDefinitions.Add(new ColumnDefinition { Width = new GridLength(1, GridUnitType.Star) });
        head.ColumnDefinitions.Add(new ColumnDefinition { Width = GridLength.Auto });
        head.Children.Add(Ui.VStack(2, Ui.Text(title, "TitleTextBlockStyle", wrap: false), subtitle.Length > 0 ? Ui.Quiet(subtitle) : null));
        var tools = Ui.HStack(8);
        tools.VerticalAlignment = VerticalAlignment.Center;
        if (root && Model.Section != Section.Settings) tools.Children.Add(YearPicker());
        foreach (var a in actions) tools.Children.Add(a);
        Grid.SetColumn(tools, 1);
        head.Children.Add(tools);

        var column = new Border { Child = content, MaxWidth = 1120, Padding = new Thickness(36, 0, 36, 40), HorizontalAlignment = HorizontalAlignment.Stretch };
        var scroll = new ScrollViewer { Content = column, VerticalScrollBarVisibility = ScrollBarVisibility.Auto };
        var g = new Grid();
        g.RowDefinitions.Add(new RowDefinition { Height = GridLength.Auto });
        g.RowDefinitions.Add(new RowDefinition { Height = new GridLength(1, GridUnitType.Star) });
        g.Children.Add(head);
        Grid.SetRow(scroll, 1);
        g.Children.Add(scroll);
        return g;
    }

    ComboBox YearPicker() {
        var years = Model.Years();
        var box = new ComboBox { MinWidth = 96 };
        foreach (var y in years) box.Items.Add(y.ToString());
        box.SelectedIndex = Math.Max(0, Array.IndexOf(years, Model.Year));
        Ui.AutomationName(box, "Tax year");
        ToolTipService.SetToolTip(box, "Tax year");
        box.SelectionChanged += (_, _) => {
            if (box.SelectedIndex < 0) return;
            var y = years[box.SelectedIndex];
            // The page (and this box) is rebuilt; let the event finish first.
            Window.DispatcherQueue.TryEnqueue(() => Model.SetYear(y));
        };
        return box;
    }

    void Keys(UIElement root) {
        void Add(VirtualKey key, VirtualKeyModifiers mods, Action act) {
            var k = new KeyboardAccelerator { Key = key, Modifiers = mods };
            k.Invoked += (_, e) => { if (Model.Session != null) { act(); e.Handled = true; } };
            root.KeyboardAccelerators.Add(k);
        }
        Add(VirtualKey.N, VirtualKeyModifiers.Control, () => _ = Dialogs.Expense(this));
        Add(VirtualKey.L, VirtualKeyModifiers.Control, () => Model.Lock());
        Add(VirtualKey.Left, VirtualKeyModifiers.Menu, () => Model.Back());
        Add(VirtualKey.GoBack, VirtualKeyModifiers.None, () => Model.Back());
        root.KeyboardAcceleratorPlacementMode = KeyboardAcceleratorPlacementMode.Hidden;
        // The mouse's back button.
        root.PointerPressed += (_, e) => {
            if (e.GetCurrentPoint(root).Properties.IsXButton1Pressed && Model.Back()) e.Handled = true;
        };
    }
}
