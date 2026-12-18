//! The records a profile keeps. Money is kobo; dates are "YYYY-MM-DD".
//! `id` is 0 on a record that hasn't been saved yet.

use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "ffi", derive(uniffi::Enum))]
#[serde(rename_all = "snake_case")]
pub enum SourceKind {
    Salaried,
    Freelance,
}

/// A job (salaried) or a freelance business / side hustle.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "ffi", derive(uniffi::Record))]
pub struct Source {
    #[serde(skip)]
    pub id: i64,
    pub kind: SourceKind,
    pub name: String,
    /// Salaried: the employment type ("full-time"…). Freelance: what the business does.
    pub detail: Option<String>,
    pub archived: bool,
}

/// One payslip from a salaried source.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "ffi", derive(uniffi::Record))]
pub struct Payslip {
    #[serde(skip)]
    pub id: i64,
    pub source_id: i64,
    pub tax_year: i32,
    pub period_label: String,
    pub gross_pay: i64,
    pub paye_deducted: i64,
    pub pension: i64,
    pub nhf: i64,
    pub nhis: i64,
}

/// One payment to a freelance source.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "ffi", derive(uniffi::Record))]
pub struct Payout {
    #[serde(skip)]
    pub id: i64,
    pub source_id: i64,
    pub date: String,
    pub client: String,
    pub description: Option<String>,
    pub gross_amount: i64,
    pub wht_deducted: i64,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "ffi", derive(uniffi::Record))]
pub struct Expense {
    #[serde(skip)]
    pub id: i64,
    pub source_id: i64,
    pub date: String,
    pub description: String,
    pub vendor: Option<String>,
    pub amount: i64,
    pub category: String,
    /// The payout this cost belongs to (a job cost), or None for an overhead.
    pub payout_id: Option<i64>,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "ffi", derive(uniffi::Enum))]
#[serde(rename_all = "snake_case")]
pub enum ReliefKind {
    /// Amount is the annual rent paid; the relief is a capped share of it.
    Rent,
    LifeAssurance,
    Pension,
    Nhf,
    Nhis,
    MortgageInterest,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "ffi", derive(uniffi::Record))]
pub struct Relief {
    #[serde(skip)]
    pub id: i64,
    pub tax_year: i32,
    pub kind: ReliefKind,
    pub detail: String,
    pub amount: i64,
}

/// A profile as the lock screen lists it (no secrets).
#[derive(Debug, Clone, PartialEq, Eq)]
#[cfg_attr(feature = "ffi", derive(uniffi::Record))]
pub struct Profile {
    pub id: String,
    pub name: String,
    pub currency: String,
}

/// A payout with the costs linked to it, whatever year those costs fall in.
#[derive(Debug, Clone, PartialEq, Eq)]
#[cfg_attr(feature = "ffi", derive(uniffi::Record))]
pub struct PayoutDetail {
    pub payout: Payout,
    pub linked_expenses: Vec<Expense>,
    pub linked_total: i64,
    pub net: i64,
}

/// One source's year: gross, costs, net, and its share of the one tax figure.
#[derive(Debug, Clone, PartialEq)]
#[cfg_attr(feature = "ffi", derive(uniffi::Record))]
pub struct SourceYear {
    pub source: Source,
    pub gross: i64,
    pub costs: i64,
    /// Freelance costs reduce profit; a salaried source's costs are tracked only.
    pub deductible_costs: i64,
    pub net: i64,
    /// What it adds to income before reliefs.
    pub contribution: i64,
    /// PAYE or WHT already paid.
    pub credits: i64,
    pub records: u32,
    pub tax_share: i64,
    pub share: f64,
}

#[derive(Debug, Clone, PartialEq)]
#[cfg_attr(feature = "ffi", derive(uniffi::Record))]
pub struct Summary {
    pub tax_year: i32,
    pub tax: crate::tax::TaxResult,
    pub sources: Vec<SourceYear>,
    pub total_gross: i64,
    pub total_costs: i64,
    /// Every source's net, less the estimated tax.
    pub net_after_tax: i64,
    pub total_reliefs_claimed: i64,
    pub record_count: u32,
}
