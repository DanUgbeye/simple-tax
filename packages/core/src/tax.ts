import config2026 from "./configs/tax-2026.json" with { type: "json" };

export type Band = { upTo: number | null; rate: number; label: string };
export type TaxConfig = typeof config2026;

const CONFIGS: Record<number, TaxConfig> = { 2026: config2026 };

export function getConfig(taxYear: number): TaxConfig {
  const c = CONFIGS[taxYear];
  if (!c) throw new Error(`No tax configuration for ${taxYear}. Add packages/core/src/configs/tax-${taxYear}.json.`);
  return c;
}

export function hasConfig(taxYear: number): boolean {
  return CONFIGS[taxYear] !== undefined;
}

export type TaxInputs = {
  taxYear: number;
  /** Salary side */
  employmentGross: number;
  payeAlreadyPaid: number;
  pension: number;
  nhf: number;
  nhis: number;
  lifeAssurance: number;
  /** Side-income side */
  sideIncomeGross: number;
  linkedExpenses: number;   // costs tied to a specific job
  overheadExpenses: number; // general business costs
  /**
   * Per freelance source. When given, it replaces the three pooled figures
   * above: each source's profit is floored at zero on its own, so one
   * hustle's loss can't offset salary or another hustle.
   */
  freelance?: { gross: number; deductibleExpenses: number }[];
  whtAlreadyPaid: number;
  /** Reliefs */
  annualRent: number;
  /** Interest on a mortgage for an owner-occupied home. */
  mortgageInterest?: number;
};

export type BandCharge = {
  label: string;
  rate: number;
  amountInBand: number;
  tax: number;
};

export type TaxResult = {
  taxYear: number;
  regime: string;
  verified: boolean;
  lastVerified: string | null;
  /** True when no bracket file exists for this year — income is still totalled,
   *  but no tax figure is produced rather than inventing one from another year. */
  configMissing: boolean;

  employmentGross: number;
  sideIncomeGross: number;
  totalDeductibleExpenses: number;
  sideIncomeProfit: number;
  totalIncome: number;

  statutoryDeductions: number;
  rentRelief: number;
  /** Mortgage interest on an owner-occupied home. */
  otherReliefs: number;
  totalReliefs: number;

  taxableIncome: number;
  bandCharges: BandCharge[];
  taxDue: number;

  taxAlreadyPaid: number;
  balance: number; // positive = you owe, negative = overpaid
  effectiveRate: number;
};

/** Progressive band application. `upTo` values are cumulative ceilings in kobo. */
function applyBands(taxable: number, bands: Band[]): BandCharge[] {
  const charges: BandCharge[] = [];
  let lowerBound = 0;

  for (const band of bands) {
    if (taxable <= lowerBound) break;

    const ceiling = band.upTo ?? Infinity;
    const amountInBand = Math.min(taxable, ceiling) - lowerBound;
    if (amountInBand <= 0) {
      lowerBound = ceiling;
      continue;
    }

    charges.push({
      label: band.label,
      rate: band.rate,
      amountInBand,
      tax: Math.round(amountInBand * band.rate),
    });

    lowerBound = ceiling;
  }

  return charges;
}

function totals(input: TaxInputs) {
  if (input.freelance) {
    const totalDeductibleExpenses = input.freelance.reduce((n, f) => n + f.deductibleExpenses, 0);
    const sideIncomeProfit = input.freelance.reduce((n, f) => n + Math.max(0, f.gross - f.deductibleExpenses), 0);
    return { totalDeductibleExpenses, sideIncomeProfit, totalIncome: input.employmentGross + sideIncomeProfit };
  }
  const totalDeductibleExpenses = input.linkedExpenses + input.overheadExpenses;
  const sideIncomeProfit = Math.max(0, input.sideIncomeGross - totalDeductibleExpenses);
  const totalIncome = input.employmentGross + sideIncomeProfit;
  return { totalDeductibleExpenses, sideIncomeProfit, totalIncome };
}

export function computeTax(input: TaxInputs): TaxResult {
  // A year with no bracket file is a normal state, not an error — an expense
  // paid in January can create next year's records long before that year's
  // bands are published. Total the income, but refuse to guess at a tax figure.
  if (!hasConfig(input.taxYear)) return withoutConfig(input);

  const cfg = getConfig(input.taxYear);
  const { totalDeductibleExpenses, sideIncomeProfit, totalIncome } = totals(input);

  // Nigerian PIT is assessed on aggregate income, so salary and side profit
  // are added together and run through ONE set of bands. This is why you can't
  // just compute the side income separately and add the two tax figures.
  const statutoryDeductions =
    (cfg.statutoryDeductions.pension ? input.pension : 0) +
    (cfg.statutoryDeductions.nhf ? input.nhf : 0) +
    (cfg.statutoryDeductions.nhis ? input.nhis : 0) +
    (cfg.statutoryDeductions.lifeAssurance ? input.lifeAssurance : 0);

  const rentRelief = cfg.rentRelief.enabled
    ? Math.min(Math.round(input.annualRent * cfg.rentRelief.rateOfAnnualRent), cfg.rentRelief.capKobo)
    : 0;

  const mortgageInterest = input.mortgageInterest ?? 0;
  const totalReliefs = statutoryDeductions + rentRelief + mortgageInterest;
  const taxableIncome = Math.max(0, totalIncome - totalReliefs);

  const bandCharges = applyBands(taxableIncome, cfg.bands as Band[]);
  const taxDue = bandCharges.reduce((sum, c) => sum + c.tax, 0);

  // PAYE your employer already remitted, plus any WHT clients withheld.
  const taxAlreadyPaid = input.payeAlreadyPaid + input.whtAlreadyPaid;

  return {
    taxYear: input.taxYear,
    regime: cfg.regime,
    verified: cfg.verified,
    lastVerified: cfg.lastVerified,
    configMissing: false,
    employmentGross: input.employmentGross,
    sideIncomeGross: input.sideIncomeGross,
    totalDeductibleExpenses,
    sideIncomeProfit,
    totalIncome,
    statutoryDeductions,
    rentRelief,
    otherReliefs: mortgageInterest,
    totalReliefs,
    taxableIncome,
    bandCharges,
    taxDue,
    taxAlreadyPaid,
    balance: taxDue - taxAlreadyPaid,
    effectiveRate: totalIncome > 0 ? taxDue / totalIncome : 0,
  };
}

function withoutConfig(input: TaxInputs): TaxResult {
  const { totalDeductibleExpenses, sideIncomeProfit, totalIncome } = totals(input);

  return {
    taxYear: input.taxYear,
    regime: `No tax bands configured for ${input.taxYear}`,
    verified: false,
    lastVerified: null,
    configMissing: true,
    employmentGross: input.employmentGross,
    sideIncomeGross: input.sideIncomeGross,
    totalDeductibleExpenses,
    sideIncomeProfit,
    totalIncome,
    statutoryDeductions: 0,
    rentRelief: 0,
    otherReliefs: 0,
    totalReliefs: 0,
    taxableIncome: 0,
    bandCharges: [],
    taxDue: 0,
    taxAlreadyPaid: input.payeAlreadyPaid + input.whtAlreadyPaid,
    balance: 0,
    effectiveRate: 0,
  };
}

/**
 * Splits `total` across `weights` in proportion, in whole kobo, so the parts
 * add up to exactly `total` (largest remainder). All-zero weights get nothing.
 */
export function allocate(total: number, weights: number[]): number[] {
  const sum = weights.reduce((n, w) => n + w, 0);
  if (sum <= 0 || total <= 0) return weights.map(() => 0);
  const exact = weights.map((w) => (total * w) / sum);
  const parts = exact.map(Math.floor);
  let left = total - parts.reduce((n, p) => n + p, 0);
  const order = exact.map((x, i) => [x - Math.floor(x), i] as const).sort((a, b) => b[0] - a[0]);
  for (const [, i] of order) {
    if (left <= 0) break;
    parts[i]! += 1;
    left -= 1;
  }
  return parts;
}
