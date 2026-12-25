//! One native library for the mobile and Apple apps. The core does the work;
//! this crate re-exports its UniFFI scaffolding so the symbols end up here.

pub use simpletax_core::*;

simpletax_core::uniffi_reexport_scaffolding!();
