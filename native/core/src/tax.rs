//! The tax engine: a line-for-line port of packages/core/src/tax.ts. The bands
//! come from the same JSON files the TypeScript app reads, so a correction to
//! a band never touches code in either place.

use serde::Deserialize;

const CONFIG_2026: &str = include_str!("../../../packages/core/src/configs/tax-2026.json");

#[derive(Debug, Clone, Deserialize)]
struct ConfigBand {
    #[serde(rename = "upTo")]
    up_to: Option<i64>,
    rate: f64,
    label: String,
}

#[derive(Debug, Clone, Deserialize)]
struct RentRelief {
    enabled: bool,
    #[serde(rename = "rateOfAnnualRent")]
    rate_of_annual_rent: f64,
    #[serde(rename = "capKobo")]
    cap_kobo: i64,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
struct StatutoryDeductions {
    pension: bool,
    nhf: bool,
    nhis: bool,
    life_assurance: bool,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct TaxConfig {
    regime: String,
    verified: bool,
    last_verified: Option<String>,
    bands: Vec<ConfigBand>,
    rent_relief: RentRelief,
    statutory_deductions: StatutoryDeductions,
}

/// The bands for a year, or None when no bracket file exists for it.
pub(crate) fn config(tax_year: i32) -> Option<TaxConfig> {
    match tax_year {
        2026 => Some(serde_json::from_str(CONFIG_2026).expect("tax-2026.json is valid")),
        _ => None,
    }
}

pub fn has_config(tax_year: i32) -> bool {
    config(tax_year).is_some()
}

/// One freelance source: its profit is floored at zero on its own.
#[derive(Debug, Clone, Default, PartialEq, Eq)]
#[cfg_attr(feature = "ffi", derive(uniffi::Record))]
pub struct FreelanceInput {
    pub gross: i64,
    pub deductible_expenses: i64,
}

#[derive(Debug, Clone, Default, PartialEq, Eq)]
#[cfg_attr(feature = "ffi", derive(uniffi::Record))]
pub struct TaxInputs {
    pub tax_year: i32,
    pub employment_gross: i64,
    pub paye_already_paid: i64,
    pub pension: i64,
    pub nhf: i64,
    pub nhis: i64,
    pub life_assurance: i64,
    pub side_income_gross: i64,
    pub linked_expenses: i64,
    pub overhead_expenses: i64,
    /// When given, replaces the pooled side-income figures above.
    pub freelance: Option<Vec<FreelanceInput>>,
    pub wht_already_paid: i64,
    pub annual_rent: i64,
    pub mortgage_interest: i64,
}

#[derive(Debug, Clone, PartialEq)]
#[cfg_attr(feature = "ffi", derive(uniffi::Record))]
pub struct BandCharge {
    pub label: String,
    pub rate: f64,
    pub amount_in_band: i64,
    pub tax: i64,
}

#[derive(Debug, Clone, PartialEq)]
#[cfg_attr(feature = "ffi", derive(uniffi::Record))]
pub struct TaxResult {
    pub tax_year: i32,
    pub regime: String,
    pub verified: bool,
    pub last_verified: Option<String>,
    /// No bracket file for this year: income is totalled, but no tax figure is guessed.
    pub config_missing: bool,
    pub employment_gross: i64,
    pub side_income_gross: i64,
    pub total_deductible_expenses: i64,
    pub side_income_profit: i64,
    pub total_income: i64,
    pub statutory_deductions: i64,
    pub rent_relief: i64,
    pub other_reliefs: i64,
    pub total_reliefs: i64,
    pub taxable_income: i64,
    pub band_charges: Vec<BandCharge>,
    pub tax_due: i64,
    pub tax_already_paid: i64,
    /// Positive: you owe. Negative: overpaid.
    pub balance: i64,
    pub effective_rate: f64,
}

/// Progressive bands; `up_to` values are cumulative ceilings in kobo.
fn apply_bands(taxable: i64, bands: &[ConfigBand]) -> Vec<BandCharge> {
    let mut charges = Vec::new();
    let mut lower = 0i64;
    for band in bands {
        if taxable <= lower {
            break;
        }
        let ceiling = band.up_to.unwrap_or(i64::MAX);
        let amount = taxable.min(ceiling) - lower;
        if amount > 0 {
            charges.push(BandCharge { label: band.label.clone(), rate: band.rate, amount_in_band: amount, tax: (amount as f64 * band.rate).round() as i64 });
        }
        lower = ceiling;
    }
    charges
}

struct Totals {
    total_deductible_expenses: i64,
    side_income_profit: i64,
    total_income: i64,
}

fn totals(i: &TaxInputs) -> Totals {
    let (total_deductible_expenses, side_income_profit) = match &i.freelance {
        Some(f) => (f.iter().map(|x| x.deductible_expenses).sum(), f.iter().map(|x| (x.gross - x.deductible_expenses).max(0)).sum()),
        None => {
            let d = i.linked_expenses + i.overhead_expenses;
            (d, (i.side_income_gross - d).max(0))
        }
    };
    Totals { total_deductible_expenses, side_income_profit, total_income: i.employment_gross + side_income_profit }
}

/// Salary and side profit are added together and run through ONE set of bands
/// (Nigerian PIT is assessed on aggregate income).
pub fn compute_tax(i: &TaxInputs) -> TaxResult {
    let t = totals(i);
    let already = i.paye_already_paid + i.wht_already_paid;
    let Some(cfg) = config(i.tax_year) else {
        return TaxResult {
            tax_year: i.tax_year,
            regime: format!("No tax bands configured for {}", i.tax_year),
            verified: false,
            last_verified: None,
            config_missing: true,
            employment_gross: i.employment_gross,
            side_income_gross: i.side_income_gross,
            total_deductible_expenses: t.total_deductible_expenses,
            side_income_profit: t.side_income_profit,
            total_income: t.total_income,
            statutory_deductions: 0,
            rent_relief: 0,
            other_reliefs: 0,
            total_reliefs: 0,
            taxable_income: 0,
            band_charges: vec![],
            tax_due: 0,
            tax_already_paid: already,
            balance: 0,
            effective_rate: 0.0,
        };
    };
    let sd = &cfg.statutory_deductions;
    let statutory = [(sd.pension, i.pension), (sd.nhf, i.nhf), (sd.nhis, i.nhis), (sd.life_assurance, i.life_assurance)]
        .iter()
        .filter(|(on, _)| *on)
        .map(|(_, v)| v)
        .sum::<i64>();
    let rent_relief = if cfg.rent_relief.enabled {
        ((i.annual_rent as f64 * cfg.rent_relief.rate_of_annual_rent).round() as i64).min(cfg.rent_relief.cap_kobo)
    } else {
        0
    };
    let total_reliefs = statutory + rent_relief + i.mortgage_interest;
    let taxable = (t.total_income - total_reliefs).max(0);
    let band_charges = apply_bands(taxable, &cfg.bands);
    let tax_due = band_charges.iter().map(|c| c.tax).sum();
    TaxResult {
        tax_year: i.tax_year,
        regime: cfg.regime,
        verified: cfg.verified,
        last_verified: cfg.last_verified,
        config_missing: false,
        employment_gross: i.employment_gross,
        side_income_gross: i.side_income_gross,
        total_deductible_expenses: t.total_deductible_expenses,
        side_income_profit: t.side_income_profit,
        total_income: t.total_income,
        statutory_deductions: statutory,
        rent_relief,
        other_reliefs: i.mortgage_interest,
        total_reliefs,
        taxable_income: taxable,
        band_charges,
        tax_due,
        tax_already_paid: already,
        balance: tax_due - already,
        effective_rate: if t.total_income > 0 { tax_due as f64 / t.total_income as f64 } else { 0.0 },
    }
}

/// Splits `total` across `weights` in proportion, in whole kobo, so the parts
/// add up to exactly `total` (largest remainder). All-zero weights get nothing.
pub fn allocate(total: i64, weights: &[i64]) -> Vec<i64> {
    let sum: i64 = weights.iter().sum();
    if sum <= 0 || total <= 0 {
        return vec![0; weights.len()];
    }
    let exact: Vec<f64> = weights.iter().map(|&w| total as f64 * w as f64 / sum as f64).collect();
    let mut parts: Vec<i64> = exact.iter().map(|x| x.floor() as i64).collect();
    let mut left = total - parts.iter().sum::<i64>();
    let mut order: Vec<(f64, usize)> = exact.iter().enumerate().map(|(i, x)| (x - x.floor(), i)).collect();
    order.sort_by(|a, b| b.0.partial_cmp(&a.0).unwrap_or(std::cmp::Ordering::Equal));
    for (_, i) in order {
        if left <= 0 {
            break;
        }
        parts[i] += 1;
        left -= 1;
    }
    parts
}
