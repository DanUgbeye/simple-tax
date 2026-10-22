import Module from "node:module";
const load = (Module as any)._load;
(Module as any)._load = function (r: string, ...a: unknown[]) { return r === "server-only" ? {} : load.call(this, r, ...a); };

const { db, schema } = await import("../src/lib/db");
const { getIncomeForYear, getLinkOptions, getIncomeLookup, getYearSummary, getCrossYearLinks } =
  await import("../src/lib/queries");
const { eq } = await import("drizzle-orm");

const pass = (label: string, ok: boolean, detail = "") =>
  console.log(`${ok ? "PASS" : "FAIL"}  ${label}${detail ? `  — ${detail}` : ""}`);

// Paid in Dec 2098; subcontractor paid in Jan 2099.
const inc = db.insert(schema.income).values({
  date: "2098-12-20", taxYear: 2098, client: "Late Payer Ltd", grossAmount: 20_000_00, whtDeducted: 0,
}).returning().get();

const exp = db.insert(schema.expenses).values({
  date: "2099-01-08", taxYear: 2099, vendor: "Subcontractor", amount: 8_000_00,
  category: "subcontractor", incomeId: inc.id,
}).returning().get();

try {
  // 1. The job's page must still show the cost, even though it's next year's.
  const y2098 = (await getIncomeForYear(2098)).find((r) => r.id === inc.id)!;
  pass("cost visible on the job", y2098.linkedExpenses.length === 1);
  pass("net reflects all costs", y2098.net === 12_000_00, `net=${y2098.net / 100}`);
  pass("flagged as cross-year", y2098.crossYearExpenses.length === 1);
  pass("this-year deduction is 0", y2098.linkedTotalThisYear === 0);

  // 2. The edit dropdown must retain the off-year job — the data-loss bug.
  const opts = await getLinkOptions(exp.taxYear, exp.incomeId);
  pass("dropdown keeps off-year job", opts.some((o) => o.id === inc.id),
       `options=[${opts.map((o) => `${o.id}:${o.taxYear}`).join(", ")}]`);

  // Without the fix the option list is empty and the select falls back to "none".
  const naive = await getLinkOptions(exp.taxYear, null);
  pass("regression guard is meaningful", !naive.some((o) => o.id === inc.id),
       "naive lookup genuinely drops it");

  // 3. The link must resolve by id regardless of year.
  pass("lookup resolves across years", (await getIncomeLookup()).get(inc.id)?.client === "Late Payer Ltd");

  // 4. Tax must deduct in the year PAID, not the year earned.
  const s98 = await getYearSummary(2098);
  const s99 = await getYearSummary(2099);
  pass("2098 deducts nothing", s98.linkedExpenses === 0);
  pass("2098 profit is full gross", s98.tax.sideIncomeProfit === 20_000_00, `profit=${s98.tax.sideIncomeProfit / 100}`);
  pass("2099 takes the deduction", s99.linkedExpenses === 8_000_00);

  // Neither year has a bracket file, so both must degrade cleanly rather than throw.
  pass("missing config flagged", s98.tax.configMissing && s99.tax.configMissing);
  pass("no invented tax figure", s98.tax.taxDue === 0 && s99.tax.taxDue === 0);
  pass("income still totalled", s98.tax.totalIncome === 20_000_00);

  // 5. The cross-year report finds it.
  const flagged = await getCrossYearLinks();
  pass("reported as cross-year link", flagged.some((f) => f.expense.id === exp.id));
} finally {
  // Must run even when an assertion throws — leftovers from a failed run would
  // silently corrupt the next one's totals.
  db.delete(schema.expenses).where(eq(schema.expenses.id, exp.id)).run();
  db.delete(schema.income).where(eq(schema.income.id, inc.id)).run();
  console.log("\ncleaned up");
}
