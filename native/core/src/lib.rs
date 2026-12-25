//! SimpleTax's shared core, written once and compiled to native code for every
//! platform: the tax engine, the records model and encrypted local storage.
//! The Linux app (GTK4) links it directly; iOS/macOS (SwiftUI) and Android
//! (Jetpack Compose) call it through UniFFI bindings (native/ffi).

pub mod crypto;
mod demo;
pub mod model;
pub mod money;
pub mod store;
pub mod tax;

pub use model::*;
pub use money::{format_money, format_money_short, money_parts, tax_year_of, to_kobo, MoneyParts};
pub use store::{Session, Vault};
pub use tax::{allocate, compute_tax, BandCharge, FreelanceInput, TaxInputs, TaxResult};

#[cfg(feature = "ffi")]
uniffi::setup_scaffolding!();

#[derive(Debug, thiserror::Error)]
#[cfg_attr(feature = "ffi", derive(uniffi::Error), uniffi(flat_error))]
pub enum CoreError {
    #[error("That passcode isn't right.")]
    WrongPasscode,
    #[error("Not found.")]
    NotFound,
    #[error("{reason}")]
    Invalid { reason: String },
    #[error("Stored data couldn't be read.")]
    Corrupt,
    #[error("Storage error: {reason}")]
    Storage { reason: String },
}

impl From<rusqlite::Error> for CoreError {
    fn from(e: rusqlite::Error) -> Self {
        CoreError::Storage { reason: e.to_string() }
    }
}

/// Exported helpers for the native UIs.
#[cfg_attr(feature = "ffi", uniffi::export)]
pub fn format_amount(minor: i64, currency: String) -> String {
    format_money(minor, &currency)
}

#[cfg_attr(feature = "ffi", uniffi::export)]
pub fn format_amount_short(minor: i64, currency: String) -> String {
    format_money_short(minor, &currency)
}

#[cfg_attr(feature = "ffi", uniffi::export)]
pub fn amount_parts(minor: i64, currency: String) -> MoneyParts {
    money_parts(minor, &currency)
}

#[cfg_attr(feature = "ffi", uniffi::export)]
pub fn estimate_tax(inputs: TaxInputs) -> TaxResult {
    compute_tax(&inputs)
}
