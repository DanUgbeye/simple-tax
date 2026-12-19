//! Money is an integer number of minor units (kobo for NGN): 1 naira = 100 kobo.
//! Dates are ISO "YYYY-MM-DD"; the Nigerian tax year is the calendar year.

/// Naira to kobo, rounded like the TypeScript `toKobo`.
pub fn to_kobo(naira: f64) -> i64 {
    (naira * 100.0).round() as i64
}

/// The currency's symbol, for the currencies a profile can pick.
pub fn currency_symbol(currency: &str) -> &'static str {
    match currency {
        "NGN" => "₦",
        "USD" => "$",
        "GBP" => "£",
        "EUR" => "€",
        "GHS" => "GH₵",
        "KES" => "KSh",
        _ => "",
    }
}

/// The amount split for two-tier figures: "₦" · "1,250,000" · ".00".
#[derive(Debug, Clone, PartialEq, Eq)]
#[cfg_attr(feature = "ffi", derive(uniffi::Record))]
pub struct MoneyParts {
    pub negative: bool,
    pub symbol: String,
    pub whole: String,
    pub fraction: String,
}

pub fn money_parts(minor: i64, currency: &str) -> MoneyParts {
    let abs = minor.unsigned_abs();
    let digits = (abs / 100).to_string();
    let mut whole = String::with_capacity(digits.len() + digits.len() / 3);
    for (i, c) in digits.chars().enumerate() {
        if i > 0 && (digits.len() - i) % 3 == 0 {
            whole.push(',');
        }
        whole.push(c);
    }
    MoneyParts { negative: minor < 0, symbol: currency_symbol(currency).to_string(), whole, fraction: format!(".{:02}", abs % 100) }
}

/// "₦1,141,800.00", or "−₦612,400.00" for a negative amount.
pub fn format_money(minor: i64, currency: &str) -> String {
    let p = money_parts(minor, currency);
    format!("{}{}{}{}", if p.negative { "−" } else { "" }, p.symbol, p.whole, p.fraction)
}

/// "₦1,141,800": whole units only, for compact rows.
pub fn format_money_short(minor: i64, currency: &str) -> String {
    let p = money_parts(minor, currency);
    format!("{}{}{}", if p.negative { "−" } else { "" }, p.symbol, p.whole)
}

/// The tax year of an ISO date ("2026-09-24" → 2026).
pub fn tax_year_of(date: &str) -> Option<i32> {
    date.get(0..4)?.parse().ok()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn formats() {
        assert_eq!(format_money(114_180_000, "NGN"), "₦1,141,800.00");
        assert_eq!(format_money(-61_240_000, "NGN"), "−₦612,400.00");
        assert_eq!(format_money(5, "NGN"), "₦0.05");
        assert_eq!(format_money_short(100_000, "USD"), "$1,000");
        assert_eq!(to_kobo(51033.33), 5_103_333);
        assert_eq!(tax_year_of("2027-01-08"), Some(2027));
    }
}
