using Microsoft.UI.Xaml;
using Microsoft.UI.Xaml.Controls;
using Microsoft.UI.Xaml.Input;
using SimpleTax.Model;
using Windows.System;

namespace SimpleTax.UI;

/// Unlock with the passcode, or make the first profile.
static class LockScreen {
    public static UIElement Build(Shell shell) =>
        shell.Model.Profiles.Length == 0 ? Create(shell, canGoBack: false) : Unlock(shell);

    static UIElement Frame(UIElement form) {
        var column = new Border { Child = form, MaxWidth = 380, Padding = new Thickness(24, 40, 24, 40), HorizontalAlignment = HorizontalAlignment.Center, VerticalAlignment = VerticalAlignment.Center };
        return new ScrollViewer { Content = column, VerticalScrollBarVisibility = ScrollBarVisibility.Auto };
    }

    static StackPanel Head(string title, string text) {
        var mark = Ui.Mark(72);
        ((FrameworkElement)mark).HorizontalAlignment = HorizontalAlignment.Center;
        var t = Ui.Text(title, "TitleTextBlockStyle");
        var d = Ui.Quiet(text);
        t.TextAlignment = d.TextAlignment = TextAlignment.Center;
        var p = Ui.VStack(8, mark, t, d);
        p.Margin = new Thickness(0, 0, 0, 16);
        return p;
    }

    static UIElement Unlock(Shell shell) {
        var model = shell.Model;
        var profiles = model.Profiles;
        var picker = new ComboBox { Header = "Profile", HorizontalAlignment = HorizontalAlignment.Stretch };
        foreach (var p in profiles) picker.Items.Add(p.Name);
        picker.SelectedIndex = 0;
        var pass = new PasswordBox { PlaceholderText = "6-digit passcode", MaxLength = AppModel.PasscodeLength, InputScope = Scope(Microsoft.UI.Xaml.Input.InputScopeNameValue.NumericPin) };
        Ui.AutomationName(pass, "Passcode");
        var error = Ui.Text("", "Error");
        error.Visibility = Visibility.Collapsed;
        var ring = new ProgressRing { IsActive = false, Width = 20, Height = 20 };
        var unlock = new Button { Content = "Unlock", Style = Theme.Style("AccentButtonStyle"), HorizontalAlignment = HorizontalAlignment.Stretch };
        var other = new HyperlinkButton { Content = "New profile", HorizontalAlignment = HorizontalAlignment.Center };

        var busy = false;
        async void Attempt() {
            if (busy || pass.Password.Length == 0) return;
            busy = true;
            unlock.IsEnabled = false;
            ring.IsActive = true;
            var err = await model.Unlock(profiles[Math.Max(0, picker.SelectedIndex)], pass.Password);
            // On success the shell has already moved on.
            if (err != null) {
                busy = false;
                unlock.IsEnabled = true;
                ring.IsActive = false;
                pass.Password = "";
                error.Text = err;
                error.Visibility = Visibility.Visible;
                pass.Focus(FocusState.Programmatic);
            }
        }
        unlock.Click += (_, _) => Attempt();
        pass.KeyDown += (_, e) => { if (e.Key == VirtualKey.Enter) Attempt(); };
        // Six digits is the whole passcode: open straight away.
        pass.PasswordChanged += (_, _) => { if (pass.Password.Length == AppModel.PasscodeLength) Attempt(); };
        other.Click += (_, _) => Replace(shell, Create(shell, canGoBack: true));

        var first = profiles.Length == 1 ? profiles[0].Name.Split(' ')[0] : "";
        var form = Ui.VStack(12,
            Head(first.Length > 0 ? $"Welcome back, {first}" : "Welcome back", "Your records are locked. Enter your 6-digit passcode to open them."),
            profiles.Length > 1 ? picker : null, pass, error,
            unlock, ring, other);
        ring.HorizontalAlignment = HorizontalAlignment.Center;
        pass.Loaded += (_, _) => pass.Focus(FocusState.Programmatic);
        return Frame(form);
    }

    static UIElement Create(Shell shell, bool canGoBack) {
        var model = shell.Model;
        var name = new TextBox { Header = "Your name", PlaceholderText = "Adaeze Okafor" };
        var pass = new PasswordBox { Header = "6-digit passcode", MaxLength = AppModel.PasscodeLength, InputScope = Scope(InputScopeNameValue.NumericPin) };
        var again = new PasswordBox { Header = "Passcode again", MaxLength = AppModel.PasscodeLength, InputScope = Scope(InputScopeNameValue.NumericPin) };
        var demo = new ToggleSwitch { Header = "Add example data", OnContent = "A salary, a design studio and some costs", OffContent = "Start empty" };
        var error = Ui.Text("", "Error");
        error.Visibility = Visibility.Collapsed;
        var create = new Button { Content = "Create profile", Style = Theme.Style("AccentButtonStyle"), HorizontalAlignment = HorizontalAlignment.Stretch };
        var back = new HyperlinkButton { Content = "Back to unlock", HorizontalAlignment = HorizontalAlignment.Center };

        create.Click += async (_, _) => {
            create.IsEnabled = false;
            var err = await model.CreateProfile(name.Text, pass.Password, again.Password, demo.IsOn);
            if (err != null) {
                create.IsEnabled = true;
                error.Text = err;
                error.Visibility = Visibility.Visible;
            }
        };
        back.Click += (_, _) => Replace(shell, Unlock(shell));
        name.Loaded += (_, _) => name.Focus(FocusState.Programmatic);
        return Frame(Ui.VStack(14,
            Head("Welcome to SimpleTax", "Keep your income, costs and reliefs in one place and see your tax as you go. Everything stays on this PC, encrypted with your passcode."),
            name, pass, again, demo, error, create, canGoBack ? back : null));
    }

    static InputScope Scope(InputScopeNameValue v) {
        var s = new InputScope();
        s.Names.Add(new InputScopeName(v));
        return s;
    }

    static void Replace(Shell shell, UIElement next) => shell.SetBody(next);
}
