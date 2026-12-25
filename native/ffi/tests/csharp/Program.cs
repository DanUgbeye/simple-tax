// Runs the generated C# bindings against the real core.
using SimpleTax.Core;

static void Check(bool ok, string what) { if (!ok) throw new Exception("failed: " + what); }

var dir = Directory.CreateTempSubdirectory().FullName;
using var vault = Vault.Open(Path.Combine(dir, "t.db"));
using var session = vault.CreateProfile("Ada Obi", "NGN", "246810");
session.SeedDemo();

var t = session.Summary(2026).Tax;
Console.WriteLine($"tax due      {SimpletaxCoreMethods.FormatAmount(t.TaxDue, "NGN")}");
Console.WriteLine($"still to pay {SimpletaxCoreMethods.FormatAmount(t.Balance, "NGN")}");
Check(t.TaxDue == 140_856_000 && t.Balance == 79_616_004, "tax figures");

var studio = session.Sources().First(s => s.Kind == SourceKind.Freelance);
session.SaveExpense(new Expense(0, studio.Id, "2026-12-18", "Figma seat", null, 3_650_000, "software", null));
Console.WriteLine($"costs now    {SimpletaxCoreMethods.FormatAmount(session.Summary(2026).TotalCosts, "NGN")}");

try {
    vault.Unlock(session.Profile().Id, "000000");
    throw new Exception("wrong passcode was accepted");
} catch (CoreException.WrongPasscode e) {
    Console.WriteLine($"wrong passcode refused: {e.Message}");
}
Console.WriteLine("C# bindings OK");
