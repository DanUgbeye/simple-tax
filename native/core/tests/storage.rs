use simpletax_core::*;

#[test]
fn passcode_unlocks_and_records_are_sealed_on_disk() {
    let dir = tempfile::tempdir().unwrap();
    let path = dir.path().join("simpletax.db").to_string_lossy().to_string();
    let id = {
        let v = Vault::open(path.clone()).unwrap();
        let s = v.create_profile("Adaeze Okafor".into(), "NGN".into(), "246810".into()).unwrap();
        s.seed_demo().unwrap();
        s.profile().id
    };
    let v = Vault::open(path.clone()).unwrap();
    assert_eq!(v.profiles().unwrap().len(), 1);
    assert!(matches!(v.unlock(id.clone(), "000000".into()), Err(CoreError::WrongPasscode)));
    assert!(matches!(v.create_profile("X".into(), "NGN".into(), "12ab".into()), Err(CoreError::Invalid { .. })));
    let s = v.unlock(id, "246810".into()).unwrap();
    assert_eq!(s.sources().unwrap().len(), 3);
    drop((s, v));

    // Nothing a record holds is readable in the database file.
    let mut bytes = std::fs::read(&path).unwrap();
    if let Ok(wal) = std::fs::read(format!("{path}-wal")) {
        bytes.extend(wal);
    }
    for secret in ["Studio North", "Kora Labs", "Domain + hosting", "Flat in Yaba"] {
        assert!(!bytes.windows(secret.len()).any(|w| w == secret.as_bytes()), "{secret} is in plain text on disk");
    }
}

#[test]
fn rules_hold() {
    let v = Vault::open(":memory:".into()).unwrap();
    let s = v.create_profile("A".into(), "NGN".into(), "135790".into()).unwrap();
    s.seed_demo().unwrap();
    let kora = s.sources().unwrap().into_iter().find(|x| x.name == "Kora Labs").unwrap();
    assert!(s.delete_source(kora.id).is_err(), "a source with records can't be deleted");
    let bad = Payout { id: 0, source_id: kora.id, date: "2026-01-01".into(), client: "X".into(), description: None, gross_amount: 1, wht_deducted: 0 };
    assert!(s.save_payout(bad).is_err(), "payouts belong to freelance sources");
    // Deleting a payout keeps its costs, as overheads.
    let north = s.payouts(None).unwrap().into_iter().find(|p| p.client == "Studio North").unwrap();
    s.delete_payout(north.id).unwrap();
    assert!(s.expenses(None).unwrap().iter().any(|e| e.description == "Domain + hosting" && e.payout_id.is_none()));
    // Another profile can't see these records.
    let other = v.create_profile("B".into(), "NGN".into(), "111111".into()).unwrap();
    assert!(other.sources().unwrap().is_empty());
}
