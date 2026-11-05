import { allocate, computeTax, formatNaira, toKobo } from "../packages/core/src/index";

// Scenario: salaried at NGN 9,000,000/yr with PAYE deducted, plus the
// 150k payout where 75k went to a subcontractor.
const r = computeTax({
  taxYear: 2026,
  employmentGross: toKobo(9_000_000),
  payeAlreadyPaid: toKobo(1_000_000),
  pension: toKobo(720_000),
  nhf: toKobo(225_000),
  nhis: 0,
  lifeAssurance: 0,
  sideIncomeGross: toKobo(150_000),
  linkedExpenses: toKobo(75_000),
  overheadExpenses: 0,
  whtAlreadyPaid: 0,
  annualRent: toKobo(3_000_000),
});

console.log("Employment gross      ", formatNaira(r.employmentGross));
console.log("Side income gross     ", formatNaira(r.sideIncomeGross));
console.log("  less deductible     ", formatNaira(r.totalDeductibleExpenses));
console.log("Side income PROFIT    ", formatNaira(r.sideIncomeProfit));
console.log("Total income          ", formatNaira(r.totalIncome));
console.log("Statutory deductions  ", formatNaira(r.statutoryDeductions));
console.log("Rent relief           ", formatNaira(r.rentRelief));
console.log("TAXABLE INCOME        ", formatNaira(r.taxableIncome));
console.log("---");
for (const b of r.bandCharges) {
  console.log(`  ${b.label.padEnd(22)} @${(b.rate * 100).toFixed(0).padStart(3)}%  on ${formatNaira(b.amountInBand).padStart(16)} = ${formatNaira(b.tax)}`);
}
console.log("---");
console.log("Tax due               ", formatNaira(r.taxDue));
console.log("Already paid (PAYE)   ", formatNaira(r.taxAlreadyPaid));
console.log("BALANCE               ", formatNaira(r.balance), r.balance > 0 ? "(you owe)" : "(overpaid)");
console.log("Effective rate        ", (r.effectiveRate * 100).toFixed(2) + "%");

// Sanity: band amounts must sum back to taxable income
const summed = r.bandCharges.reduce((s, b) => s + b.amountInBand, 0);
console.log("\nband coverage check   ", summed === r.taxableIncome ? "PASS" : `FAIL ${summed} != ${r.taxableIncome}`);

// Sanity: a zero-income year owes nothing
const zero = computeTax({ taxYear: 2026, employmentGross: 0, payeAlreadyPaid: 0, pension: 0, nhf: 0, nhis: 0, lifeAssurance: 0, sideIncomeGross: 0, linkedExpenses: 0, overheadExpenses: 0, whtAlreadyPaid: 0, annualRent: 0 });
console.log("zero-income check     ", zero.taxDue === 0 ? "PASS" : "FAIL");

// Sanity: expenses exceeding income must not create negative profit
const loss = computeTax({ taxYear: 2026, employmentGross: 0, payeAlreadyPaid: 0, pension: 0, nhf: 0, nhis: 0, lifeAssurance: 0, sideIncomeGross: toKobo(50_000), linkedExpenses: toKobo(80_000), overheadExpenses: 0, whtAlreadyPaid: 0, annualRent: 0 });
console.log("loss-clamp check      ", loss.sideIncomeProfit === 0 ? "PASS" : "FAIL");

// Sanity: a year without a bracket file refuses to produce a number
const missing = computeTax({ taxYear: 2099, employmentGross: toKobo(1_000), payeAlreadyPaid: 0, pension: 0, nhf: 0, nhis: 0, lifeAssurance: 0, sideIncomeGross: 0, linkedExpenses: 0, overheadExpenses: 0, whtAlreadyPaid: 0, annualRent: 0 });
console.log("missing-config check  ", missing.configMissing ? "PASS" : "FAIL");

// Sanity: one source's loss doesn't offset another's profit (spec §9 rule 2)
const base = { taxYear: 2026, employmentGross: 0, payeAlreadyPaid: 0, pension: 0, nhf: 0, nhis: 0, lifeAssurance: 0, sideIncomeGross: 0, linkedExpenses: 0, overheadExpenses: 0, whtAlreadyPaid: 0, annualRent: 0 };
const split = computeTax({ ...base, freelance: [{ gross: toKobo(500_000), deductibleExpenses: toKobo(100_000) }, { gross: toKobo(50_000), deductibleExpenses: toKobo(200_000) }] });
console.log("per-source loss check ", split.sideIncomeProfit === toKobo(400_000) && split.totalDeductibleExpenses === toKobo(300_000) ? "PASS" : `FAIL ${split.sideIncomeProfit}`);

// Sanity: allocated shares add back up to the total, in proportion
const parts = allocate(100, [1, 1, 1]);
const parts2 = allocate(toKobo(1_141_800), [toKobo(7_855_000), toKobo(600_000), toKobo(325_000)]);
console.log("allocation check      ", parts.reduce((a, b) => a + b, 0) === 100 && parts2.reduce((a, b) => a + b, 0) === toKobo(1_141_800) && allocate(5, [0, 0])[0] === 0 ? "PASS" : `FAIL ${parts} ${parts2}`);
