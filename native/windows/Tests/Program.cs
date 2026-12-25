// The Windows app's model layer against the real core. Mirrors apple/Tests/linux.
using SimpleTax.Core;
using SimpleTax.Model;
using static SimpleTax.Model.Format;

var failures = 0;
void Check(bool ok, string what, [System.Runtime.CompilerServices.CallerLineNumber] int line = 0) {
    if (!ok) { failures++; Console.WriteLine($"FAIL line {line}: {what}"); }
}

var dir = Directory.CreateTempSubdirectory().FullName;
var model = new AppModel(Path.Combine(dir, "t.db"));
Check(model.Profiles.Length == 0 && model.Session == null, "starts locked with no profiles");
var sessionEvents = 0;
model.SessionChanged += () => sessionEvents++;

// First run.
Check(await model.CreateProfile("", "123456", "123456", false) == "Add your name.", "name required");
Check(await model.CreateProfile("Ada", "123", "123", false) == "The passcode is 6 digits.", "6 digits");
Check(await model.CreateProfile("Ada", "123456", "654321", false) == "The two passcodes don't match.", "match");

model.OpenDemo();
var s = model.Session!;
Check(model.Year == 2026, $"opens on the newest year with records ({model.Year})");
var sum = s.Summary(model.Year);
Check(sum.Tax.TaxDue == 140_856_000 && sum.Tax.Balance == 79_616_004, "tax matches the Rust engine");

// Lock, wrong passcode, unlock.
model.Lock();
Check(model.Session == null && model.Profiles.Length == 1, "lock drops the session");
var wrong = await model.Unlock(model.Profiles[0], "000000");
Check(wrong == "That passcode isn't right.", $"wrong passcode message: {wrong}");
var ok = await model.Unlock(model.Profiles[0], AppModel.DemoPasscode);
Check(ok == null && model.Session != null, "unlocks");
Check(sessionEvents == 3, $"session events: {sessionEvents}");
var session = model.Session!;

// Navigation.
model.Go(Section.Income);
model.Push(new Route.SourcePage(1));
Check(model.Stack.SequenceEqual([new Route.SourcePage(1)]), "push onto the open section");
Check(model.Back() && model.Stack.Count == 0 && !model.Back(), "back pops, then stops");
model.Push(new Route.SourcePage(1));
model.Go(Section.Income);
Check(model.Stack.Count == 0, "picking the section again goes to its root");

// Expenses list.
var sources = session.Sources();
var payouts = session.Payouts(null);
var expenses = session.Expenses(2026);
var groups = Logic.ExpenseGroups(expenses, sources, payouts, ExpenseFilter.All, "");
Check(groups.Select(g => g.Month).SequenceEqual(["September", "August", "March"]), $"grouped by month, newest first: {string.Join(",", groups.Select(g => g.Month))}");
Check(groups[0].Rows[0].How == "Studio North", "linked rows name the payout");
Check(groups.Sum(g => g.Total) == expenses.Sum(e => e.Amount), "month totals add up");
Check(Logic.ExpenseGroups(expenses, sources, payouts, ExpenseFilter.NotDeductible, "").SelectMany(g => g.Rows).Select(r => r.Expense.Description).SequenceEqual(["Laptop repair (work machine)"]), "not deductible = a job's costs");
Check(Logic.ExpenseGroups(expenses, sources, payouts, ExpenseFilter.All, "namecheap").SelectMany(g => g.Rows).Count() == 1, "search finds the vendor");

// New expense: checks, then a real save.
string? Refusal(Action a) { try { a(); return null; } catch (FormException e) { return e.Message; } }
Check(Refusal(() => Logic.MakeExpense("", "x", "", "2026-12-18", 1, null, "software")) == "Enter the amount, like 18,000.", "amount required");
Check(Refusal(() => Logic.MakeExpense("5", " ", "", "2026-12-18", 1, null, "software")) == "Say what the expense was for.", "description required");
var studio = sources.First(x => x.Kind == SourceKind.Freelance);
var e = Logic.MakeExpense("36,500", "Figma seat", " ", "2026-12-18", studio.Id, null, "software");
Check(e.Amount == 3_650_000 && e.Vendor == null, "parses ₦36,500 and drops a blank vendor");
var before = model.Revision;
Check(model.Write(x => x.SaveExpense(e)) == null && model.Revision == before + 1, "save bumps the revision");
Check(session.Summary(2026).TotalCosts == sum.TotalCosts + 3_650_000, "costs include the new expense");
Check(model.Write(x => x.SaveExpense(new Expense(0, studio.Id, "soon", "x", null, 1, "other", null))) != null, "core refuses a bad date");

// The other forms.
Check(Refusal(() => Logic.MakeSource(SourceKind.Freelance, " ", "")) == "Add a name.", "source name");
Check(Refusal(() => Logic.MakePayout(studio.Id, "", "2026-12-01", "100", "", "")) == "Who paid you?", "payout client");
Check(Refusal(() => Logic.MakePayout(studio.Id, "Acme", "2026-12-01", "", "", "")) == "Enter the amount, like 18,000.", "payout amount");
var p = Logic.MakePayout(studio.Id, "Acme", "2026-12-01", "250,000", "", " ");
Check(p.GrossAmount == 25_000_000 && p.WhtDeducted == 0 && p.Description == null, "payout parses");
Check(model.Write(x => x.SavePayout(p)) == null, "payout saves");
var slip = Logic.MakePayslip(1, 2026, "December", "900,000", "120,000", "", "");
Check(slip.PeriodLabel == "December 2026" && slip.PayeDeducted == 12_000_000, "payslip parses");
var relief = Logic.MakeRelief(2026, ReliefKind.LifeAssurance, " Policy ", "50000");
Check(relief.Detail == "Policy" && relief.Amount == 5_000_000, "relief parses");
var reliefsBefore = session.Summary(2026).Tax.TotalReliefs;
Check(model.Write(x => x.SaveRelief(relief)) == null && session.Summary(2026).Tax.TotalReliefs > reliefsBefore, "relief lowers taxable income");

// Formatting.
Check(ParseAmount("18000.505") == 1_800_051, "rounds half kobo");
Check(ParseAmount("abc") == null && ParseAmount("1.2.3") == null, "rejects junk");
Check(ShortDate("2026-09-20") == "20 Sep" && LongDate("2026-01-08") == "8 Jan 2026", "dates");
Check(Initials("Adaeze Okafor") == "AO", "initials");
Check(Pct(0.153, 1) == "15.3%" && Pct(0.85) == "85%" && Pct(0.035) == "3.5%", "percentages");
Check(Logic.SummaryText(sum, "Adaeze Okafor", "NGN").Contains("Still to pay        ₦796,160.04"), "summary text");
Check(MoneyShort(900_000_000, "NGN") == "₦9,000,000", $"short amounts: {MoneyShort(900_000_000, "NGN")}");

model.Lock();
Console.WriteLine(failures == 0 ? "Windows model layer OK" : $"{failures} failed");
return failures == 0 ? 0 : 1;
