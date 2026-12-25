using SimpleTax.Core;

namespace SimpleTax.Model;

enum Section { Overview, Income, Expenses, Reliefs, Reports, Settings }

/// Pages opened over a section.
abstract record Route {
    public sealed record SourcePage(long Id) : Route;
    public sealed record PayoutPage(long Id) : Route;
}

/// App state. The work happens in the shared Rust core: this holds the unlocked
/// session and remembers where the user is. No UI types, so it is tested on any OS.
sealed class AppModel {
    public const int PasscodeLength = 6;
    public const string DemoName = "Adaeze Okafor";
    public const string DemoPasscode = "246810";

    public Vault Vault { get; }
    public Profile[] Profiles { get; private set; }
    public Session? Session { get; private set; }
    public int Year { get; set; } = Format.CurrentYear();
    public Section Section { get; private set; } = Section.Overview;
    public List<Route> Stack { get; } = [];
    /// Bumped after every write so pages reload.
    public int Revision { get; private set; }

    /// Raised after unlock and lock.
    public event Action? SessionChanged;
    /// Raised after a save, a year change or a move between pages.
    public event Action? Changed;

    public AppModel(string path) {
        Vault = Vault.Open(path);
        Profiles = Vault.Profiles();
    }

    public string Currency => Session?.Profile().Currency ?? "NGN";
    public string Money(long v) => Format.Money(v, Currency);
    public string MoneyShort(long v) => Format.MoneyShort(v, Currency);
    public string Minus(long v) => Format.Minus(v, Currency);

    public int[] Years() => Session?.Years(Format.CurrentYear()) ?? [Year];

    void Open(Session s) {
        Session = s;
        var now = Format.CurrentYear();
        // Start on the newest year with records, so a fresh unlock isn't an empty page.
        Year = s.Years(now).Where(y => y <= now).DefaultIfEmpty(now).First();
        Section = Section.Overview;
        Stack.Clear();
        Profiles = Vault.Profiles();
        SessionChanged?.Invoke();
    }

    /// Drops the session; the core frees the data key with it.
    public void Lock() {
        var s = Session;
        Session = null;
        Stack.Clear();
        s?.Dispose();
        Profiles = Vault.Profiles();
        SessionChanged?.Invoke();
    }

    public void Go(Section s) {
        Section = s;
        Stack.Clear();
        Changed?.Invoke();
    }

    public void Push(Route r) {
        Stack.Add(r);
        Changed?.Invoke();
    }

    public bool Back() {
        if (Stack.Count == 0) return false;
        Stack.RemoveAt(Stack.Count - 1);
        Changed?.Invoke();
        return true;
    }

    public void SetYear(int y) {
        if (y == Year) return;
        Year = y;
        Changed?.Invoke();
    }

    /// Unlocks off the UI thread (Argon2 takes a moment). Returns an error message, or null.
    /// Call from the UI thread: the session is opened on the caller's context.
    public async Task<string?> Unlock(Profile profile, string passcode) {
        try {
            var s = await Task.Run(() => Vault.Unlock(profile.Id, passcode));
            Open(s);
            return null;
        } catch (Exception e) {
            return Format.Message(e);
        }
    }

    public async Task<string?> CreateProfile(string name, string passcode, string again, bool demo) {
        var n = name.Trim();
        if (n.Length == 0) return "Add your name.";
        if (passcode.Length != PasscodeLength || !passcode.All(char.IsAsciiDigit)) return "The passcode is 6 digits.";
        if (passcode != again) return "The two passcodes don't match.";
        try {
            var s = await Task.Run(() => {
                var s = Vault.CreateProfile(n, "NGN", passcode);
                if (demo) s.SeedDemo();
                return s;
            });
            Open(s);
            return null;
        } catch (Exception e) {
            return Format.Message(e);
        }
    }

    /// For screenshots and trying the app: the example profile, created the first time.
    public void OpenDemo() {
        if (Profiles.FirstOrDefault(p => p.Name == DemoName) is { } p) {
            Open(Vault.Unlock(p.Id, DemoPasscode));
        } else {
            var s = Vault.CreateProfile(DemoName, "NGN", DemoPasscode);
            s.SeedDemo();
            Open(s);
        }
    }

    /// Runs a save against the core; returns its message if it refuses.
    public string? Write(Action<Session> block) {
        if (Session is not { } s) return "Locked.";
        try {
            block(s);
            Revision++;
            Changed?.Invoke();
            return null;
        } catch (Exception e) {
            return Format.Message(e);
        }
    }
}
