//! The Rust engine must give the same kobo as packages/core/src/tax.ts. The
//! expected numbers come from running the TypeScript engine on the same inputs.

use simpletax_core::*;

fn base() -> TaxInputs {
    TaxInputs { tax_year: 2026, ..Default::default() }
}

#[test]
fn check_tax_scenario_matches_typescript() {
    let r = compute_tax(&TaxInputs {
        employment_gross: to_kobo(9_000_000.0),
        paye_already_paid: to_kobo(1_000_000.0),
        pension: to_kobo(720_000.0),
        nhf: to_kobo(225_000.0),
        side_income_gross: to_kobo(150_000.0),
        linked_expenses: to_kobo(75_000.0),
        annual_rent: to_kobo(3_000_000.0),
        ..base()
    });
    assert_eq!(r.taxable_income, 763_000_000);
    assert_eq!(r.tax_due, 116_340_000);
    assert_eq!(r.balance, 16_340_000);
    assert_eq!(r.band_charges.iter().map(|b| b.tax).collect::<Vec<_>>(), vec![0, 33_000_000, 83_340_000]);
    assert_eq!(r.band_charges.iter().map(|b| b.amount_in_band).sum::<i64>(), r.taxable_income, "bands cover taxable income");
}

#[test]
fn edge_cases() {
    assert_eq!(compute_tax(&base()).tax_due, 0, "zero income owes nothing");
    let loss = compute_tax(&TaxInputs { side_income_gross: to_kobo(50_000.0), linked_expenses: to_kobo(80_000.0), ..base() });
    assert_eq!(loss.side_income_profit, 0, "a loss is floored at zero");
    let missing = compute_tax(&TaxInputs { tax_year: 2099, employment_gross: to_kobo(1_000.0), ..base() });
    assert!(missing.config_missing && missing.tax_due == 0, "no bands, no guessed figure");
    let split = compute_tax(&TaxInputs {
        freelance: Some(vec![
            FreelanceInput { gross: to_kobo(500_000.0), deductible_expenses: to_kobo(100_000.0) },
            FreelanceInput { gross: to_kobo(50_000.0), deductible_expenses: to_kobo(200_000.0) },
        ]),
        ..base()
    });
    assert_eq!((split.side_income_profit, split.total_deductible_expenses), (40_000_000, 30_000_000), "one source's loss doesn't offset another");
}

#[test]
fn allocation_matches_typescript() {
    assert_eq!(allocate(100, &[1, 1, 1]), vec![34, 33, 33]);
    assert_eq!(allocate(to_kobo(1_141_800.0), &[to_kobo(7_855_000.0), to_kobo(600_000.0), to_kobo(325_000.0)]), vec![102_150_786, 7_802_733, 4_226_481]);
    assert_eq!(allocate(5, &[0, 0]), vec![0, 0]);
}

#[test]
fn demo_profile_summary_matches_typescript() {
    let vault = Vault::open(":memory:".into()).unwrap();
    let s = vault.create_profile("Adaeze Okafor".into(), "NGN".into(), "246810".into()).unwrap();
    s.seed_demo().unwrap();
    let sum = s.summary(2026).unwrap();
    let t = &sum.tax;
    assert_eq!(
        (t.total_income, t.total_reliefs, t.taxable_income, t.tax_due, t.tax_already_paid, t.balance),
        (919_200_000, 20_000_000, 899_200_000, 140_856_000, 61_239_996, 79_616_004)
    );
    assert_eq!(sum.sources.iter().map(|x| x.tax_share).collect::<Vec<_>>(), vec![120_368_133, 15_507_645, 4_980_222]);
    assert_eq!(sum.sources.iter().map(|x| x.tax_share).sum::<i64>(), t.tax_due);
    // The 2027 transport cost is in 2027, not 2026.
    assert_eq!(s.expenses(Some(2027)).unwrap().len(), 1);
    assert_eq!(s.years(2026).unwrap(), vec![2027, 2026]);
    let north = s.payouts(Some(2026)).unwrap().into_iter().find(|p| p.client == "Studio North").unwrap();
    let d = s.payout_detail(north.id).unwrap();
    assert_eq!((d.linked_total, d.net), (to_kobo(30_000.0), to_kobo(570_000.0)), "linked costs from any year");
}
