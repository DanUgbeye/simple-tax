//! cargo run --release --example bench
//! Times unlock, writes and a full-year summary on a profile with 10,000 records.

use std::time::Instant;

use simpletax_core::*;

fn main() {
    let dir = std::env::temp_dir().join(format!("simpletax-bench-{}", std::process::id()));
    std::fs::create_dir_all(&dir).unwrap();
    let path = dir.join("bench.db").to_string_lossy().to_string();
    let v = Vault::open(path.clone()).unwrap();
    let s = v.create_profile("Bench".into(), "NGN".into(), "246810".into()).unwrap();
    s.seed_demo().unwrap();
    let studio = s.sources().unwrap().into_iter().find(|x| x.name == "A.O. Studio").unwrap();

    let t = Instant::now();
    for i in 0..10_000 {
        s.save_expense(Expense { id: 0, source_id: studio.id, date: format!("2026-{:02}-{:02}", i % 12 + 1, i % 28 + 1), description: format!("Expense {i}"), vendor: None, amount: 1_000 + i, category: "software".into(), payout_id: None }).unwrap();
    }
    let write = t.elapsed();
    let id = s.profile().id;
    drop(s);

    let t = Instant::now();
    let s = v.unlock(id, "246810".into()).unwrap();
    let unlock = t.elapsed();

    let t = Instant::now();
    let mut sum = s.summary(2026).unwrap();
    let first = t.elapsed();
    let t = Instant::now();
    for _ in 0..20 {
        sum = s.summary(2026).unwrap();
    }
    let warm = t.elapsed() / 20;
    println!("records: {}", sum.record_count);
    println!("10,000 encrypted writes: {:?} ({:.1} µs each)", write, write.as_secs_f64() * 1e6 / 10_000.0);
    println!("unlock (Argon2id 19 MiB): {unlock:?}");
    println!("summary, first: {first:?}; warm average: {warm:?}");
    println!("tax due: {}", format_money(sum.tax.tax_due, "NGN"));
    std::fs::remove_dir_all(dir).ok();
}
