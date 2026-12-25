using System.Globalization;
using SimpleTax.Core;

namespace SimpleTax.Model;

/// Labels, dates and amounts, the same as the other apps.
static class Format {
    public static readonly string[] Months = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

    static (int Y, int M, int D)? Parts(string d) {
        var p = d.Split('-');
        if (p.Length != 3 || !int.TryParse(p[0], out var y) || !int.TryParse(p[1], out var m) || !int.TryParse(p[2], out var day) || m < 1 || m > 12) return null;
        return (y, m, day);
    }

    /// "2026-09-20" → "20 Sep".
    public static string ShortDate(string d) => Parts(d) is { } p ? $"{p.D} {Months[p.M - 1][..3]}" : d;
    /// "2026-09-20" → "20 Sep 2026".
    public static string LongDate(string d) => Parts(d) is { } p ? $"{p.D} {Months[p.M - 1][..3]} {p.Y}" : d;
    public static string MonthOf(string d) => Parts(d) is { } p ? Months[p.M - 1] : "Undated";

    public static DateTimeOffset? DateFrom(string d) => Parts(d) is { } p ? new DateTimeOffset(p.Y, p.M, Math.Clamp(p.D, 1, DateTime.DaysInMonth(p.Y, p.M)), 0, 0, 0, TimeSpan.Zero) : null;
    public static string IsoDate(DateTimeOffset d) => d.ToString("yyyy-MM-dd", CultureInfo.InvariantCulture);
    public static string Today() => DateTime.Now.ToString("yyyy-MM-dd", CultureInfo.InvariantCulture);
    public static int CurrentYear() => DateTime.Now.Year;

    public static readonly (string Key, string Label)[] Categories = [
        ("subcontractor", "Subcontractor"), ("materials", "Materials"), ("software", "Software"),
        ("equipment", "Equipment"), ("travel", "Travel"), ("internet & phone", "Internet & phone"),
        ("professional fees", "Professional fees"), ("bank charges", "Bank charges"), ("other", "Other"),
    ];

    public static string CategoryLabel(string c) => Categories.FirstOrDefault(x => x.Key == c).Label ?? c;

    public static readonly ReliefKind[] ReliefKinds = [ReliefKind.Rent, ReliefKind.LifeAssurance, ReliefKind.Pension, ReliefKind.Nhf, ReliefKind.Nhis, ReliefKind.MortgageInterest];

    public static string ReliefLabel(ReliefKind k) => k switch {
        ReliefKind.Rent => "Rent relief",
        ReliefKind.LifeAssurance => "Life insurance premium",
        ReliefKind.Pension => "Pension contribution",
        ReliefKind.Nhf => "NHF contribution",
        ReliefKind.Nhis => "NHIS contribution",
        _ => "Mortgage interest",
    };

    public static string ReliefHint(ReliefKind k) => k switch {
        ReliefKind.Rent => "20% of annual rent, capped",
        ReliefKind.LifeAssurance => "Premiums on your own life",
        ReliefKind.Pension => "Voluntary contributions to your RSA",
        ReliefKind.Nhf => "National Housing Fund, 2.5% of basic",
        ReliefKind.Nhis => "Health insurance scheme",
        _ => "Interest on a home you live in",
    };

    public static string KindLabel(SourceKind k) => k == SourceKind.Salaried ? "Salaried" : "Freelance";

    public static string Initials(string name) =>
        string.Concat(name.Split(' ', StringSplitOptions.RemoveEmptyEntries).Take(2).Select(w => char.ToUpperInvariant(w[0])));

    public static string Plural(long n, string one, string? many = null) => $"{n} {(n == 1 ? one : many ?? one + "s")}";

    public static string Pct(double f, int? decimals = null) {
        var d = decimals ?? (f * 100 < 10 ? 1 : 0);
        return (f * 100).ToString("F" + d, CultureInfo.InvariantCulture) + "%";
    }

    /// "18,000" or "18000.50" → kobo, or null if it isn't an amount.
    public static long? ParseAmount(string text) {
        var clean = new string(text.Where(c => char.IsAsciiDigit(c) || c == '.').ToArray());
        if (clean.Length == 0 || !decimal.TryParse(clean, NumberStyles.AllowDecimalPoint, CultureInfo.InvariantCulture, out var d)) return null;
        try { return (long)Math.Round(d * 100, 0, MidpointRounding.AwayFromZero); } catch (OverflowException) { return null; }
    }

    public static string Money(long minor, string currency) => SimpletaxCoreMethods.FormatAmount(minor, currency);
    public static string MoneyShort(long minor, string currency) => SimpletaxCoreMethods.FormatAmountShort(minor, currency);
    public static string Minus(long minor, string currency) => minor == 0 ? Money(0, currency) : "−" + Money(minor, currency);

    /// The readable text of an error: the core's own message for its errors.
    public static string Message(Exception e) => e.Message;
}
