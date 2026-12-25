//! The board's example profile (scripts/seed-demo.mts): Kora Labs (salaried),
//! A.O. Studio and Weekend tutoring (freelance). Test data only.

use crate::model::*;
use crate::money::to_kobo;
use crate::store::Session;
use crate::CoreError;

pub(crate) fn seed(s: &Session) -> Result<(), CoreError> {
    let src = |kind, name: &str, detail: &str| s.save_source(Source { id: 0, kind, name: name.into(), detail: Some(detail.into()), archived: false });
    let kora = src(SourceKind::Salaried, "Kora Labs", "Full-time")?;
    let studio = src(SourceKind::Freelance, "A.O. Studio", "Brand and web design")?;
    let tutoring = src(SourceKind::Freelance, "Weekend tutoring", "Private lessons")?;

    for (i, m) in ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"].iter().enumerate() {
        let gross = if i == 11 { 705_000.0 } else { 650_000.0 }; // a December bonus
        s.save_payslip(Payslip {
            id: 0,
            source_id: kora.id,
            tax_year: 2026,
            period_label: format!("{m} 2026"),
            gross_pay: to_kobo(gross),
            paye_deducted: to_kobo(51_033.33),
            pension: 0,
            nhf: 0,
            nhis: 0,
        })?;
    }
    let cost = |source_id, date: &str, description: &str, amount: f64, payout_id: Option<i64>, vendor: Option<&str>, category: &str| {
        s.save_expense(Expense { id: 0, source_id, date: date.into(), description: description.into(), vendor: vendor.map(Into::into), amount: to_kobo(amount), category: category.into(), payout_id })
    };
    cost(kora.id, "2026-09-20", "Laptop repair (work machine)", 18_000.0, None, None, "equipment")?;

    let payout = |source_id, date: &str, client: &str, description: &str, gross: f64| {
        s.save_payout(Payout { id: 0, source_id, date: date.into(), client: client.into(), description: Some(description.into()), gross_amount: to_kobo(gross), wht_deducted: 0 })
    };
    let north = payout(studio.id, "2026-09-24", "Studio North", "Website implementation", 600_000.0)?;
    let lumen = payout(studio.id, "2026-08-12", "Lumen Foods", "Product design sprint", 400_000.0)?;
    payout(studio.id, "2026-07-08", "Fieldwork", "Brand consulting", 250_000.0)?;
    payout(studio.id, "2026-05-02", "Kemi Bakes", "Logo refresh", 0.0)?;
    cost(studio.id, "2026-09-20", "Domain + hosting", 18_000.0, Some(north.id), Some("Namecheap"), "software")?;
    cost(studio.id, "2026-09-12", "Design software", 45_000.0, None, None, "software")?;
    cost(studio.id, "2027-01-08", "Transport to site", 12_000.0, Some(north.id), None, "travel")?;
    cost(studio.id, "2026-08-30", "Printer + ink", 20_000.0, None, None, "equipment")?;
    cost(studio.id, "2026-08-14", "Contracted dev hours", 155_000.0, Some(lumen.id), None, "subcontractor")?;

    for date in ["2026-03-07", "2026-04-04", "2026-06-06", "2026-10-03"] {
        payout(tutoring.id, date, "Lessons", "Private lessons", 100_000.0)?;
    }
    cost(tutoring.id, "2026-03-01", "Textbooks", 75_000.0, None, None, "materials")?;

    s.save_relief(Relief { id: 0, tax_year: 2026, kind: ReliefKind::Rent, detail: "Flat in Yaba".into(), amount: to_kobo(1_000_000.0) })?;
    Ok(())
}
